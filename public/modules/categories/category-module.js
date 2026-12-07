import { categoriesApi } from "./api/categories-api.js";
import { renderCategoryOptions, renderManagerList } from "./ui/category-list.js";
import { getErrorMessage, showNotification } from "../../shared/ui/notification.js";

export function createCategoryModule({ seriesId, onCategoriesChange }) {
    const categoryManager = document.querySelector("#category-manager-list");
    const categoryDialog = document.querySelector("#category-dialog");
    const imageInput = categoryDialog.querySelector('[name="imagem"]');
    const imageRemove = document.querySelector("#category-artwork-remove");
    const removeInput = imageRemove.querySelector("input");
    const imagePreview = document.querySelector("#category-artwork-preview");
    const previewImage = imagePreview.querySelector("img");
    const arcManager = document.querySelector("#arc-manager-list");
    const uploadCategory = document.querySelector("#upload-category");
    let categories = [];
    let arcs = [];
    let savedArtwork = null;
    let previewUrl = null;

    async function load() {
        [categories, arcs] = await Promise.all([categoriesApi.list(), categoriesApi.listArcs()]);
        renderManagerList(categoryManager, categories, {
            onEdit: categoryForm.edit,
            onDelete: (category) => removeCategory(category),
        });
        renderManagerList(arcManager, getArcs(seriesId), {
            onEdit: arcForm.edit,
            onDelete: (arc) => removeArc(arc),
        });
        renderCategoryOptions(uploadCategory, categories);
        onCategoriesChange();
    }

    function getArcs(categoryId) {
        return arcs.filter((arc) => arc.categoria_id === Number(categoryId));
    }

    const categoryForm = bindManagerForm("category", "RPG", async (id, values) => {
        const image = imageInput.files[0];
        if (image?.size > 8 * 1024 * 1024) throw new Error("A imagem de fundo deve ter até 8 MB.");
        if (!image) values.delete("imagem");
        if (id === null) await categoriesApi.create(values);
        else await categoriesApi.update(id, values);
        await load();
    }, setArtwork);

    function setArtwork(category) {
        savedArtwork = category?.imagem_fundo ?? null;
        imageInput.value = "";
        removeInput.checked = false;
        imageRemove.hidden = !savedArtwork;
        renderArtworkPreview();
    }

    function renderArtworkPreview() {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const file = imageInput.files[0];
        previewUrl = file ? URL.createObjectURL(file) : null;
        const source = previewUrl ?? (removeInput.checked ? null : savedArtwork);
        if (source) previewImage.src = source;
        else previewImage.removeAttribute("src");
        imagePreview.hidden = !source;
    }

    imageInput.addEventListener("change", () => {
        if (imageInput.files[0]) removeInput.checked = false;
        renderArtworkPreview();
    });
    removeInput.addEventListener("change", () => {
        if (removeInput.checked) imageInput.value = "";
        renderArtworkPreview();
    });

    const arcForm = bindManagerForm("arc", "arco", async (id, values) => {
        await categoriesApi.saveArc(seriesId, id, { nome: values.get("nome"), ordem: Number(values.get("ordem")) });
        await load();
    });

    async function removeCategory(category) {
        if (!window.confirm(`Excluir “${category.nome}” e deixar seus vídeos sem RPG?`)) return;
        try {
            await categoriesApi.remove(category.id);
            if (category.id === seriesId) {
                location.assign("/");
                return;
            }
            categoryForm.reset();
            await load();
            showNotification("RPG excluído.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    async function removeArc(arc) {
        if (!window.confirm(`Excluir “${arc.nome}” e manter seus episódios sem arco?`)) return;
        try {
            await categoriesApi.removeArc(seriesId, arc.id);
            arcForm.reset();
            await load();
            showNotification("Arco excluído.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    document.querySelector("#featured-series-edit").addEventListener("click", () => {
        const series = categories.find(({ id }) => id === seriesId);
        if (series) categoryForm.edit(series);
    });

    function openEditor(category) {
        categoryDialog.showModal();
        categoryForm.edit(category);
    }

    return { initialize: load, getCategories: () => categories, getArcs, openEditor };
}

function bindManagerForm(prefix, label, save, onSelection = () => {}) {
    const form = document.getElementById(`${prefix}-form`);
    const cancel = document.getElementById(`${prefix}-cancel-edit`);
    const submit = form.querySelector('button[type="submit"]');
    let editingId = null;

    function reset() {
        editingId = null;
        form.reset();
        submit.textContent = `Criar ${label}`;
        cancel.hidden = true;
        onSelection(null);
    }

    cancel.addEventListener("click", reset);
    form.closest("dialog").addEventListener("close", reset);
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submit.disabled = true;
        try {
            await save(editingId, new FormData(form));
            reset();
            showNotification(`${label === "RPG" ? "RPG" : "Arco"} salvo.`);
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        } finally {
            submit.disabled = false;
        }
    });

    return {
        reset,
        edit(item) {
            editingId = item.id;
            for (const name of ["nome", "descricao", "ordem"]) {
                const field = form.elements.namedItem(name);
                if (field) field.value = item[name];
            }
            submit.textContent = "Salvar alterações";
            cancel.hidden = false;
            onSelection(item);
            form.elements.namedItem("nome").focus();
        },
    };
}
