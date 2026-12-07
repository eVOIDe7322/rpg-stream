import { SqliteDatabase } from '../../../../shared/infrastructure/database/sqlite-database.js';
import { Arc, CategoryArtwork, CategoryRepository } from '../../domain/category-repository.js';
import { Category } from '../../domain/category.js';

interface CategoryRow {
    readonly id: number;
    readonly nome: string;
    readonly descricao: string;
    readonly versao_imagem: number | null;
}

const categoryColumns = 'id, nome, descricao, CASE WHEN imagem_tipo IS NOT NULL THEN imagem_versao END AS versao_imagem';

export class SqliteCategoryRepository implements CategoryRepository {
    constructor(private readonly database: SqliteDatabase) {}

    async add(category: Category, artwork?: CategoryArtwork): Promise<Category> {
        const result = await this.database.execute(
            'INSERT INTO categorias (nome, descricao, imagem_fundo, imagem_tipo, imagem_versao) VALUES (?, ?, ?, ?, ?)',
            [category.name, category.description, artwork?.data ?? null, artwork?.type ?? null, artwork ? 1 : 0],
        );

        return Category.restore(result.lastID, category.name, category.description, artwork ? 1 : null);
    }

    async findAll(): Promise<Category[]> {
        const rows = await this.database.all<CategoryRow>(
            `SELECT ${categoryColumns} FROM categorias ORDER BY nome COLLATE NOCASE`,
        );

        return rows.map((row) => Category.restore(row.id, row.nome, row.descricao, row.versao_imagem));
    }

    async findById(id: number): Promise<Category | null> {
        const row = await this.database.get<CategoryRow>(
            `SELECT ${categoryColumns} FROM categorias WHERE id = ?`,
            [id],
        );

        return row ? Category.restore(row.id, row.nome, row.descricao, row.versao_imagem) : null;
    }

    async save(category: Category, artwork?: CategoryArtwork | null): Promise<void> {
        if (artwork === undefined) {
            await this.database.execute(
                'UPDATE categorias SET nome = ?, descricao = ? WHERE id = ?',
                [category.name, category.description, category.id],
            );
        } else {
            await this.database.execute(
                `UPDATE categorias SET nome = ?, descricao = ?, imagem_fundo = ?, imagem_tipo = ?,
                 imagem_versao = imagem_versao + 1 WHERE id = ?`,
                [category.name, category.description, artwork?.data ?? null, artwork?.type ?? null, category.id],
            );
        }
    }

    async findArtwork(id: number): Promise<CategoryArtwork | null> {
        return await this.database.get<CategoryArtwork>(
            'SELECT imagem_fundo AS data, imagem_tipo AS type FROM categorias WHERE id = ? AND imagem_fundo IS NOT NULL',
            [id],
        ) ?? null;
    }

    async deleteAndUnassignVideos(id: number): Promise<boolean> {
        return this.database.transaction(async () => {
            await this.database.execute(
                'UPDATE videos SET categoria_id = NULL, arco_id = NULL, episodio_numero = NULL WHERE categoria_id = ?',
                [id],
            );

            const result = await this.database.execute(
                'DELETE FROM categorias WHERE id = ?',
                [id],
            );

            return result.changes > 0;
        });
    }

    listArcs(): Promise<Arc[]> {
        return this.database.all('SELECT id, categoria_id, nome, ordem FROM arcos ORDER BY ordem, id');
    }

    async addArc(categoryId: number, name: string, order: number): Promise<void> {
        await this.database.execute('INSERT INTO arcos (categoria_id, nome, ordem) VALUES (?, ?, ?)', [categoryId, name, order]);
    }

    async updateArc(categoryId: number, arcId: number, name: string, order: number): Promise<boolean> {
        const result = await this.database.execute('UPDATE arcos SET nome = ?, ordem = ? WHERE id = ? AND categoria_id = ?', [name, order, arcId, categoryId]);
        return result.changes > 0;
    }

    async deleteArc(categoryId: number, arcId: number): Promise<boolean> {
        const result = await this.database.execute('DELETE FROM arcos WHERE id = ? AND categoria_id = ?', [arcId, categoryId]);
        return result.changes > 0;
    }
}
