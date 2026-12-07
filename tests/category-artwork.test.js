import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import {
    CreateCategory, DeleteCategory, ListCategories, ManageArcs, RenameCategory,
} from "../dist/modules/categories/application/category-use-cases.js";
import { SqliteCategoryRepository } from "../dist/modules/categories/infrastructure/persistence/sqlite-category-repository.js";
import { CategoryController } from "../dist/modules/categories/presentation/http/category-controller.js";
import { createCategoryRouter } from "../dist/modules/categories/presentation/http/category-routes.js";
import { initializeSchema } from "../dist/shared/infrastructure/database/initialize-schema.js";
import { SqliteDatabase } from "../dist/shared/infrastructure/database/sqlite-database.js";
import { protectMutations } from "../dist/shared/presentation/http/access-control.js";
import { errorHandler } from "../dist/shared/presentation/http/error-handler.js";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nm7sAAAAASUVORK5CYII=", "base64");

test("campaign artwork can be uploaded, retained, replaced and removed", async () => {
    const database = new SqliteDatabase(":memory:");
    const repository = new SqliteCategoryRepository(database);
    const controller = new CategoryController(
        new CreateCategory(repository), new ListCategories(repository),
        new RenameCategory(repository), new DeleteCategory(repository), new ManageArcs(repository),
    );
    const app = express();
    app.use(express.json());
    app.use((request, _response, next) => {
        request.user = { id: 1, name: "test", role: request.get("x-test-role") ?? "editor" };
        next();
    });
    app.use("/categorias", protectMutations("admin", "editor"), createCategoryRouter(controller));
    app.use(errorHandler);
    const server = app.listen(0, "127.0.0.1");

    try {
        await once(server, "listening");
        const base = `http://127.0.0.1:${server.address().port}`;
        await database.execute("CREATE TABLE categorias (id INTEGER PRIMARY KEY, nome TEXT NOT NULL)");
        await database.execute("INSERT INTO categorias (nome) VALUES ('RPG anterior')");
        await initializeSchema(database);

        function artworkForm(data = png) {
            const form = new FormData();
            form.set("nome", "Costa Rubra");
            form.set("descricao", "Uma campanha no litoral.");
            form.set("imagem", new Blob([data], { type: "image/png" }), "fundo.png");
            return form;
        }

        const existing = await (await fetch(`${base}/categorias`)).json();
        assert.equal(existing[0].imagem_fundo, null);
        assert.equal((await fetch(`${base}/categorias`, {
            method: "POST", headers: { "x-test-role": "viewer" }, body: artworkForm(),
        })).status, 403);
        assert.equal((await fetch(`${base}/categorias`, {
            method: "POST", body: artworkForm(Buffer.from("<svg></svg>")),
        })).status, 400);

        const created = await fetch(`${base}/categorias`, { method: "POST", body: artworkForm() });
        assert.equal(created.status, 201);
        const category = await created.json();
        const image = await fetch(`${base}${category.imagem_fundo}`, { headers: { "x-test-role": "viewer" } });
        assert.equal(image.status, 200);
        assert.equal(image.headers.get("Content-Type"), "image/png");
        assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);

        const categoryUrl = `${base}/categorias/${category.id}`;
        const lookup = async () => (await (await fetch(`${base}/categorias`)).json()).find(({ id }) => id === category.id);
        const rename = await fetch(categoryUrl, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome: "Costa Rubra revisitada" }),
        });
        assert.equal(rename.status, 200);
        assert.equal((await lookup()).imagem_fundo, category.imagem_fundo);
        assert.equal((await fetch(categoryUrl, { method: "PATCH", body: artworkForm() })).status, 200);
        assert.notEqual((await lookup()).imagem_fundo, category.imagem_fundo);

        const remove = new FormData();
        remove.set("nome", category.nome);
        remove.set("remover_imagem", "1");
        assert.equal((await fetch(categoryUrl, { method: "PATCH", body: remove })).status, 200);
        assert.equal((await lookup()).imagem_fundo, null);
        assert.equal((await fetch(`${base}${category.imagem_fundo}`)).status, 404);
    } finally {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        await database.close();
    }
});
