import { SqliteDatabase } from './sqlite-database.js';

interface TableColumn {
    readonly name: string;
}

async function addMissingColumns(
    database: SqliteDatabase,
    table: 'videos' | 'categorias',
    columns: ReadonlyArray<readonly [string, string]>,
): Promise<void> {
    const existingColumns = new Set(
        (await database.all<TableColumn>(`PRAGMA table_info(${table})`)).map(
            (column) => column.name,
        ),
    );
    for (const [name, definition] of columns) {
        if (!existingColumns.has(name)) {
            await database.execute(
                `ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`,
            );
        }
    }
}

export async function initializeSchema(
    database: SqliteDatabase,
): Promise<void> {
    await database.execute('PRAGMA foreign_keys = ON');

    await database.execute(`
        CREATE TABLE IF NOT EXISTS categorias (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT UNIQUE NOT NULL
        )
    `);

    await addMissingColumns(database, 'categorias', [
        ['descricao', "TEXT NOT NULL DEFAULT ''"],
        ['imagem_fundo', 'BLOB'],
        ['imagem_tipo', 'TEXT'],
        ['imagem_versao', 'INTEGER NOT NULL DEFAULT 0'],
    ]);
    await database.execute(`
        CREATE TABLE IF NOT EXISTS arcos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
            nome TEXT NOT NULL,
            ordem INTEGER NOT NULL DEFAULT 1 CHECK (ordem > 0),
            UNIQUE (categoria_id, nome)
        )
    `);

    await database.execute(`
        CREATE TABLE IF NOT EXISTS videos (
            id TEXT PRIMARY KEY,
            titulo TEXT,
            caminho_playlist TEXT,
            categoria_id INTEGER,
            data_upload DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT,
            progresso INTEGER NOT NULL DEFAULT 0,
            duracao_segundos REAL,
            largura INTEGER,
            altura INTEGER,
            tamanho_bytes INTEGER,
            mensagem_erro TEXT,
            excluido_em TEXT,
            excluir_apos TEXT,
            FOREIGN KEY (categoria_id) REFERENCES categorias(id)
        )
    `);

    await addMissingColumns(database, 'videos', [
        ['progresso', 'INTEGER NOT NULL DEFAULT 0'],
        ['duracao_segundos', 'REAL'],
        ['largura', 'INTEGER'],
        ['altura', 'INTEGER'],
        ['tamanho_bytes', 'INTEGER'],
        ['mensagem_erro', 'TEXT'],
        ['excluido_em', 'TEXT'],
        ['excluir_apos', 'TEXT'],
        ['arco_id', 'INTEGER REFERENCES arcos(id) ON DELETE SET NULL'],
        ['episodio_numero', 'INTEGER CHECK (episodio_numero > 0)'],
        ['sinopse', "TEXT NOT NULL DEFAULT ''"],
    ]);
    for (const [name, operation] of [['insert', 'INSERT'], ['update', 'UPDATE OF arco_id, categoria_id']]) {
        await database.execute(`
            CREATE TRIGGER IF NOT EXISTS videos_validar_arco_${name}
            BEFORE ${operation} ON videos
            WHEN NEW.arco_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM arcos WHERE id = NEW.arco_id AND categoria_id = NEW.categoria_id
            )
            BEGIN
                SELECT RAISE(ABORT, 'O arco selecionado não pertence a este RPG.');
            END
        `);
    }
    await database.execute('CREATE INDEX IF NOT EXISTS idx_videos_arco ON videos (arco_id)');
    await database.execute(`
        UPDATE videos
        SET progresso = 100
        WHERE status = 'concluido' AND progresso < 100
    `);
    await database.execute(`
        CREATE INDEX IF NOT EXISTS idx_videos_status_categoria_data
        ON videos (status, categoria_id, data_upload DESC)
    `);

    await database.execute(`
        CREATE INDEX IF NOT EXISTS idx_videos_lixeira
        ON videos (excluido_em, excluir_apos)
    `);

    await database.execute(`
        CREATE TABLE IF NOT EXISTS video_jobs (
            video_id TEXT PRIMARY KEY,
            arquivo_temporario TEXT NOT NULL,
            estado TEXT NOT NULL,
            tentativas INTEGER NOT NULL DEFAULT 0,
            criado_em TEXT NOT NULL,
            atualizado_em TEXT NOT NULL,
            FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
        )
    `);

    await database.execute(`
        CREATE INDEX IF NOT EXISTS idx_video_jobs_estado_data
        ON video_jobs (estado, criado_em)
    `);

    await database.execute(`
        CREATE TABLE IF NOT EXISTS video_processing_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            video_id TEXT NOT NULL,
            nivel TEXT NOT NULL,
            evento TEXT NOT NULL,
            mensagem TEXT NOT NULL,
            detalhes TEXT,
            criado_em TEXT NOT NULL,
            FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
        )
    `);

    await database.execute(`
        CREATE INDEX IF NOT EXISTS idx_video_history_video_data
        ON video_processing_history (video_id, criado_em DESC)
    `);

    await database.execute(`
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT UNIQUE NOT NULL,
            senha_hash TEXT NOT NULL,
            senha_salt TEXT NOT NULL,
            papel TEXT NOT NULL CHECK (papel IN ('admin', 'editor', 'viewer')),
            ativo INTEGER NOT NULL DEFAULT 1,
            criado_em TEXT NOT NULL
        )
    `);

    await database.execute(`
        CREATE TABLE IF NOT EXISTS video_markers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            video_id TEXT NOT NULL,
            titulo TEXT NOT NULL,
            tempo_segundos REAL NOT NULL,
            criado_por INTEGER,
            criado_em TEXT NOT NULL,
            FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE,
            FOREIGN KEY (criado_por) REFERENCES usuarios(id) ON DELETE SET NULL
        )
    `);

    await database.execute(`
        CREATE INDEX IF NOT EXISTS idx_video_markers_video_time
        ON video_markers (video_id, tempo_segundos)
    `);
}
