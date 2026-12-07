import { createCategoryModule } from "../modules/categories/category-module.js";
import { createVideoModule } from "../modules/videos/video-module.js";
import { createAdminModule } from "../modules/admin/admin-module.js";
import { adminApi } from "../modules/admin/api/admin-api.js";
import {
    getErrorMessage,
    showNotification,
} from "../shared/ui/notification.js";

let videoModule;
const route = location.pathname.split("/");
const page = route[1] === "series" ? "series"
    : route[1] === "assistir" ? "watch"
    : route[1] === "biblioteca" || location.hash === "#biblioteca" ? "library"
    : "home";
const seriesId = page === "series" ? Number(route[2]) : null;
const watchId = page === "watch" ? decodeURIComponent(route[2]) : null;
document.body.dataset.page = page;
document.querySelector("#biblioteca").hidden = !["series", "library"].includes(page);
document.querySelector("#featured").hidden = !["series", "home"].includes(page);
function markNavigation() {
    for (const link of document.querySelectorAll(".site-nav a")) {
        const current = link.pathname === location.pathname && link.search === location.search && link.hash === location.hash;
        if (current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
}
markNavigation();
window.addEventListener("hashchange", markNavigation);

const categoryModule = createCategoryModule({
    seriesId,
    onCategoriesChange() {
        void videoModule?.refresh();
    },
});

for (const button of document.querySelectorAll("[data-open-dialog]")) {
    button.addEventListener("click", () => {
        const dialog = document.getElementById(button.dataset.openDialog);
        dialog.showModal();
        button.closest("details")?.removeAttribute("open");
        dialog.addEventListener("close", () => {
            const target = button.closest("details")?.querySelector("summary") ?? button;
            target.focus({ preventScroll: true });
        }, { once: true });
    });
}

for (const button of document.querySelectorAll("[data-close-dialog]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
}

document.addEventListener("click", (event) => {
    for (const details of document.querySelectorAll("details[open][data-dismiss-outside]")) {
        if (!details.contains(event.target)) details.open = false;
    }
});
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
    const details = document.activeElement?.closest("details[open][data-dismiss-outside]");
    if (details) {
        details.open = false;
        details.querySelector("summary").focus();
    }
});

try {
    const currentUser = await adminApi.me();
    document.body.dataset.role = currentUser.role;
    const profile = document.querySelector("#current-user");
    profile.title = `${currentUser.name} • ${currentUser.role}`;
    profile.querySelector(".current-user__name").textContent = currentUser.name;
    profile.querySelector(".current-user__avatar").textContent =
        Array.from(currentUser.name)[0]?.toLocaleUpperCase("pt-BR") ?? "";
    profile.hidden = false;
    document.querySelector('[data-open-dialog="admin-dialog"]').hidden = currentUser.role !== "admin";
    for (const id of ["category-dialog", "upload-dialog", "arc-dialog"]) {
        for (const button of document.querySelectorAll(`[data-open-dialog="${id}"]`)) {
            button.hidden = currentUser.role === "viewer";
        }
    }

    await categoryModule.initialize();
    videoModule = createVideoModule({
        getCategories: categoryModule.getCategories,
        getArcs: categoryModule.getArcs,
        onEditSeries: categoryModule.openEditor,
        currentUser,
        page,
        seriesId,
        watchId,
    });
    await videoModule.initialize();
    const adminModule = createAdminModule({
        currentUser,
        onLibraryChanged: videoModule.refresh,
    });
    await adminModule.initialize();
} catch (error) {
    showNotification(getErrorMessage(error), "error");
}
