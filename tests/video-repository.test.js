import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Video } from "../dist/modules/videos/domain/video.js";
import { SqliteVideoRepository } from "../dist/modules/videos/infrastructure/persistence/sqlite-video-repository.js";
import { initializeSchema } from "../dist/shared/infrastructure/database/initialize-schema.js";
import { SqliteDatabase } from "../dist/shared/infrastructure/database/sqlite-database.js";

test("repository lists live states, metadata and recovers interruptions", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "rpgstream-db-"));
    const database = new SqliteDatabase(path.join(directory, "test.db"));

    try {
        await initializeSchema(database);
        await initializeSchema(database);
        const repository = new SqliteVideoRepository(database);
        const video = Video.createProcessing(
            "video-1",
            "Sessão de teste",
            null,
            {
                durationSeconds: 90,
                width: 1280,
                height: 720,
                sizeBytes: 42_000,
            },
        );

        await repository.add(video);
        await repository.updateProgress(video.id, 35);

        const processing = await repository.findAll();
        assert.equal(processing.length, 1);
        assert.equal(processing[0].status, "processando");
        assert.equal(processing[0].progresso, 35);
        assert.equal(
            processing[0].caminho_thumbnail,
            "/videos/video-1/thumbnail.jpg",
        );

        const recovered = await repository.failInterrupted("Reiniciado.");
        assert.equal(recovered, 1);

        const failed = await repository.findAll();
        assert.equal(failed[0].status, "erro");
        assert.equal(failed[0].mensagem_erro, "Reiniciado.");
    } finally {
        await database.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test("campaign migration preserves legacy videos and episode edits survive processing", async () => {
    const database = new SqliteDatabase(":memory:");

    try {
        await database.execute("CREATE TABLE categorias (id INTEGER PRIMARY KEY, nome TEXT NOT NULL)");
        await database.execute(`CREATE TABLE videos (
            id TEXT PRIMARY KEY, titulo TEXT, caminho_playlist TEXT, categoria_id INTEGER,
            data_upload TEXT, status TEXT, FOREIGN KEY (categoria_id) REFERENCES categorias(id)
        )`);
        await database.execute("INSERT INTO categorias VALUES (1, 'Corvo'), (2, 'Lobo')");
        await database.execute("INSERT INTO videos VALUES ('legacy', 'Sessão antiga', NULL, 1, '2026-01-01', 'processando')");
        await initializeSchema(database);
        await database.execute("INSERT INTO arcos (id, categoria_id, nome) VALUES (1, 1, 'Travessia'), (2, 2, 'Retorno')");
        const repository = new SqliteVideoRepository(database);
        const processing = await repository.findById("legacy");
        assert.equal(processing.categoryId, 1);
        assert.deepEqual(processing.episodeMetadata, { arcId: null, episodeNumber: null, synopsis: "" });

        const edited = await repository.findById("legacy");
        edited.update({ title: "O primeiro passo", arcId: 2 });
        await assert.rejects(repository.saveDetails(edited), /não pertence/);
        edited.update({ arcId: 1, episodeNumber: 3, synopsis: "O grupo se prepara para partir." });
        await repository.saveDetails(edited);

        processing.markAsCompleted("/videos/legacy/playlist.m3u8");
        await repository.save(processing);
        const complete = await repository.findDetails("legacy");
        assert.equal(complete.titulo, "O primeiro passo");
        assert.equal(complete.status, "concluido");
        assert.equal(complete.arco_id, 1);
        assert.equal(complete.episodio_numero, 3);
        assert.equal(complete.sinopse, "O grupo se prepara para partir.");

        await database.execute("DELETE FROM arcos WHERE id = 1");
        const unassigned = await repository.findDetails("legacy");
        assert.equal(unassigned.arco_id, null);
        assert.equal(unassigned.categoria_id, 1);
    } finally {
        await database.close();
    }
});
