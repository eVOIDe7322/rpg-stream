import {
    jsonRequest,
    request,
} from "../../../shared/api/http-client.js";

export const categoriesApi = {
    list() {
        return request("/categorias");
    },

    create(details) {
        return request("/categorias", { method: "POST", body: details });
    },

    update(id, details) {
        return request(`/categorias/${id}`, { method: "PATCH", body: details });
    },

    remove(id) {
        return request(`/categorias/${id}`, { method: "DELETE" });
    },

    listArcs() {
        return request("/categorias/arcos");
    },

    saveArc(categoryId, arcId, details) {
        const base = `/categorias/${categoryId}/arcos`;
        return arcId === null
            ? jsonRequest(base, "POST", details)
            : jsonRequest(`${base}/${arcId}`, "PATCH", details);
    },

    removeArc(categoryId, arcId) {
        return request(`/categorias/${categoryId}/arcos/${arcId}`, { method: "DELETE" });
    },
};
