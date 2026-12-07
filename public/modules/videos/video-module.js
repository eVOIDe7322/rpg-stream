import { videosApi } from "./api/videos-api.js";
import { formatDuration, renderVideoGrid } from "./ui/video-grid.js";
import { createVideoPlayer } from "./ui/video-player.js";
import { createSeriesShowcase } from "./ui/series-showcase.js";
import {
    getErrorMessage,
    showNotification,
} from "../../shared/ui/notification.js";

const FAVORITES_STORAGE_KEY = "rpgstream:favorites";
const WATCHED_STORAGE_KEY = "rpgstream:watched";
const SERIES_LIST_STORAGE_KEY = "rpgstream:series-list";

export function createVideoModule({ getCategories, getArcs, onEditSeries, currentUser, page, seriesId, watchId }) {
    const grid = document.querySelector("#video-grid");
    const emptyState = document.querySelector("#video-empty");
    const gridTitle = document.querySelector("#video-grid-title");
    const arcFilter = document.querySelector("#arc-filter");
    const uploadDialog = document.querySelector("#upload-dialog");
    const uploadForm = document.querySelector("#upload-form");
    const uploadButton = document.querySelector("#upload-button");
    const uploadCategory = document.querySelector("#upload-category");
    const uploadArc = document.querySelector("#upload-arc");
    const uploadEpisode = document.querySelector("#upload-episode");
    const uploadProgress = document.querySelector("#upload-progress");
    const uploadProgressFill = document.querySelector(
        "#upload-progress-fill",
    );
    const uploadStatus = document.querySelector("#upload-status");
    const searchInput = document.querySelector("#video-search");
    const statusFilter = document.querySelector("#video-status-filter");
    const sortSelect = document.querySelector("#video-sort");
    const viewFilter = document.querySelector("#video-view-filter");
    const refreshButton = document.querySelector("#video-refresh");
    const exportButton = document.querySelector("#library-export");
    const videoCount = document.querySelector("#video-count");
    const pagination = document.querySelector("#video-pagination");
    const previousPageButton = document.querySelector("#video-previous-page");
    const nextPageButton = document.querySelector("#video-next-page");
    const pageStatus = document.querySelector("#video-page-status");
    const editDialog = document.querySelector("#video-edit-dialog");
    const editForm = document.querySelector("#video-edit-form");
    const editTitleInput = document.querySelector("#video-edit-title");
    const editCategorySelect = document.querySelector("#video-edit-category");
    const editArc = document.querySelector("#video-edit-arc");
    const editEpisode = document.querySelector("#video-edit-episode");
    const editSynopsis = document.querySelector("#video-edit-synopsis");
    const synopsisControls = document.querySelector("#synopsis-controls");
    const synopsisMinutes = document.querySelector("#synopsis-minutes");
    const synopsisButton = document.querySelector("#generate-synopsis");
    const synopsisStatus = document.querySelector("#synopsis-status");
    const editCancelButton = document.querySelector("#video-edit-cancel");
    const editCloseButton = document.querySelector("#video-edit-close");
    const thumbnailDialog = document.querySelector("#thumbnail-dialog");
    const thumbnailForm = document.querySelector("#thumbnail-form");
    const thumbnailTimeInput = document.querySelector("#thumbnail-time");
    const thumbnailCancelButton = document.querySelector("#thumbnail-cancel");
    const thumbnailCloseButton = document.querySelector("#thumbnail-close");
    const historyDialog = document.querySelector("#history-dialog");
    const historyTitle = document.querySelector("#history-title");
    const historyList = document.querySelector("#history-list");
    const historyCloseButton = document.querySelector("#history-close");
    const markerForm = document.querySelector("#marker-form");
    const markerTitleInput = document.querySelector("#marker-title");
    const markerTimeInput = document.querySelector("#marker-time");
    const markerList = document.querySelector("#marker-list");
    const markerCurrentButton = document.querySelector("#marker-at-current-time");
    const notificationsButton = document.querySelector("#enable-notifications");
    const episodeSelector = document.querySelector("#player-episode-select");
    const playerClose = document.querySelector("#player-close");
    const canEdit = ["admin", "editor"].includes(currentUser.role);
    const synopsisFormHint = synopsisStatus.textContent;
    const favoriteIds = readStoredIds(FAVORITES_STORAGE_KEY);
    const watchedIds = readStoredIds(WATCHED_STORAGE_KEY);
    const savedSeries = readStoredIds(SERIES_LIST_STORAGE_KEY);
    const query = new URLSearchParams(location.search);
    const showcase = createSeriesShowcase({
        page, seriesId, getCategories, getArcs, compareEpisodes, savedSeries, canEdit,
        listOnly: page === "home" && query.has("lista"),
        saveSeries: () => saveStoredIds(SERIES_LIST_STORAGE_KEY, savedSeries),
        onPlay: openWatchPage,
        onEdit: onEditSeries,
    });
    const player = createVideoPlayer({
        wrapper: document.querySelector("#player-wrapper"),
        videoElement: document.querySelector("#video-player"),
        titleElement: document.querySelector("#playing-title"),
        onPlaybackStarted: markWatched,
    });
    let activeVideo = null;
    let synopsisRequest = 0;

    const state = {
        videos: [],
        arc: "",
        search: "",
        status: "todos",
        sort: page === "series" ? "episodios" : "recentes",
        view: query.get("view") === "favoritos" ? "favoritos" : "todos",
        page: 1,
        pageSize: 12,
    };
    let refreshGeneration = 0;
    let pollingTimer;
    let editingVideo = null;
    let thumbnailVideo = null;

    async function refresh({ silent = false } = {}) {
        const generation = ++refreshGeneration;
        refreshButton.disabled = true;

        try {
            const videos = await videosApi.list();

            if (generation !== refreshGeneration) {
                return;
            }

            state.videos = videos;
            renderLibrary();
        } catch (error) {
            if (!silent) {
                showNotification(getErrorMessage(error), "error");
            }
        } finally {
            if (generation === refreshGeneration) {
                refreshButton.disabled = false;
                schedulePolling();
            }
        }
    }

    function renderArcFilter() {
        const arcs = getArcs(seriesId);
        const options = [new Option("Todos os arcos", ""), ...arcs.map((arc) => new Option(arc.nome, String(arc.id))), new Option("Sem arco", "sem-arco")];
        arcFilter.replaceChildren(...options);
        if (!options.some(({ value }) => value === state.arc)) state.arc = "";
        arcFilter.value = state.arc;
        document.querySelector("#library-arc").hidden = arcs.length === 0;
    }

    function updateEpisodeFields(category, arc, number, selected = "") {
        arc.replaceChildren(new Option("Sem arco", ""), ...getArcs(category.value).map(({ id, nome }) => new Option(nome, String(id))));
        arc.value = [...arc.options].some(({ value }) => value === selected) ? selected : "";
        arc.disabled = number.disabled = !category.value;
        if (!category.value) number.value = "";
    }

    function categoryName(video) {
        return getCategories().find(({ id }) => id === video.categoria_id)?.nome;
    }

    function episodeName(video) {
        const arc = getArcs(video.categoria_id).find(({ id }) => id === video.arco_id)?.nome;
        const number = video.episodio_numero ? `Episódio ${video.episodio_numero}` : "";
        return [arc, number].filter(Boolean).join(" • ") || categoryName(video) || "";
    }

    function compareEpisodes(first, second) {
        const arcs = getArcs(first.categoria_id);
        const arcOrder = (video) => arcs.find(({ id }) => id === video.arco_id)?.ordem ?? Infinity;
        return (arcOrder(first) - arcOrder(second)) ||
            ((first.episodio_numero ?? Infinity) - (second.episodio_numero ?? Infinity)) ||
            (new Date(first.data_upload) - new Date(second.data_upload));
    }

    function renderLibrary() {
        if (page === "watch") return;
        showcase.render(state.videos);
        if (page === "home") return;
        if (page === "series") renderArcFilter();
        const normalizedSearch = normalizeText(state.search);
        const categoryVideos = page === "series"
            ? state.videos.filter(({ categoria_id }) => categoria_id === seriesId)
            : state.videos;
        const visibleVideos = categoryVideos
            .filter(({ arco_id }) => !state.arc || (state.arc === "sem-arco" ? arco_id == null : String(arco_id) === state.arc))
            .filter(
                (video) =>
                    state.status === "todos" ||
                    video.status === state.status,
            )
            .filter((video) =>
                normalizeText(video.titulo).includes(normalizedSearch),
            )
            .filter((video) => {
                if (state.view === "favoritos") {
                    return favoriteIds.has(video.id);
                }

                if (state.view === "nao_assistidos") {
                    return !watchedIds.has(video.id);
                }

                return true;
            })
            .sort(compareVideos);

        const totalPages = Math.max(
            1,
            Math.ceil(visibleVideos.length / state.pageSize),
        );
        state.page = Math.min(state.page, totalPages);
        const pageStart = (state.page - 1) * state.pageSize;
        const pageVideos = visibleVideos.slice(
            pageStart,
            pageStart + state.pageSize,
        );

        renderVideoGrid(grid, emptyState, pageVideos, {
            onPlay: openWatchPage,
            onEdit: editVideo,
            onDelete: deleteVideo,
            onToggleFavorite: toggleFavorite,
            onChangeThumbnail: changeThumbnail,
            onPause: (video) => controlQueue(video, "pause"),
            onResume: (video) => controlQueue(video, "resume"),
            onCancel: (video) => controlQueue(video, "cancel"),
            onHistory: showHistory,
            isFavorite: (id) => favoriteIds.has(id),
            categoryName: episodeName,
            canEdit,
        });
        gridTitle.textContent = state.view === "favoritos" ? "Favoritos" : page === "series" ? "Episódios" : "Biblioteca";
        videoCount.textContent =
            visibleVideos.length === 1 ? "1 vídeo" : `${visibleVideos.length} vídeos`;
        emptyState.textContent = normalizedSearch
            ? "Nenhum vídeo corresponde à pesquisa."
            : state.view === "favoritos"
              ? "Nenhum favorito nesta seleção. Use a estrela para salvar um vídeo."
              : "Nenhum vídeo encontrado nesta seleção.";
        pagination.hidden = visibleVideos.length <= state.pageSize;
        previousPageButton.disabled = state.page <= 1;
        nextPageButton.disabled = state.page >= totalPages;
        pageStatus.textContent = `Página ${state.page} de ${totalPages}`;
    }

    function compareVideos(first, second) {
        if (state.sort === "episodios") return compareEpisodes(first, second);
        if (state.sort === "titulo") {
            return first.titulo.localeCompare(second.titulo, "pt-BR", {
                sensitivity: "base",
            });
        }

        if (state.sort === "duracao") {
            return (
                Number(second.duracao_segundos ?? 0) -
                Number(first.duracao_segundos ?? 0)
            );
        }

        return new Date(second.data_upload) - new Date(first.data_upload);
    }

    function schedulePolling() {
        window.clearTimeout(pollingTimer);

        if (
            !state.videos.some((video) =>
                ["aguardando", "processando"].includes(video.status),
            )
        ) {
            return;
        }

        pollingTimer = window.setTimeout(
            () => void refresh({ silent: true }),
            2_500,
        );
    }

    function openWatchPage(video) {
        location.assign(`/assistir/${encodeURIComponent(video.id)}`);
    }

    async function playVideo(id) {
        let started = false;
        try {
            activeVideo = await videosApi.details(id);
            if (activeVideo.status !== "concluido") throw new Error("Este episódio ainda não está pronto para reprodução.");
            player.play(activeVideo);
            started = true;
            document.title = `${activeVideo.titulo} · RPGStream`;
            document.querySelector("#playing-meta").textContent = [episodeName(activeVideo), formatDuration(activeVideo.duracao_segundos)].filter(Boolean).join(" • ");
            const synopsis = document.querySelector("#playing-synopsis");
            synopsis.textContent = activeVideo.sinopse;
            synopsis.hidden = !activeVideo.sinopse;
            renderEpisodeSelector(activeVideo);
            markerList.textContent = "Carregando marcadores…";
            await loadMarkers(id);
        } catch (error) {
            if (started) {
                markerList.textContent = getErrorMessage(error);
            } else {
                const message = document.querySelector("#watch-error");
                message.textContent = getErrorMessage(error);
                message.hidden = false;
            }
        }
    }

    function renderEpisodeSelector(video) {
        if (!video.categoria_id) return;
        playerClose.href = `/series/${video.categoria_id}`;
        playerClose.textContent = "← Voltar para o RPG";
        const episodes = state.videos.filter((item) => item.categoria_id === video.categoria_id && item.status === "concluido").sort(compareEpisodes);
        if (!episodes.some(({ id }) => id === video.id)) episodes.push(video);

        const groups = [...getArcs(video.categoria_id), { id: null, nome: "Sem arco" }].map((arc) => {
            const group = document.createElement("optgroup");
            group.label = arc.nome;
            group.append(...episodes.filter(({ arco_id }) => (arco_id ?? null) === arc.id).map((episode) => {
                const title = episode.episodio_numero ? `${episode.episodio_numero}. ${episode.titulo}` : episode.titulo;
                return new Option(title, episode.id);
            }));
            return group;
        });
        episodeSelector.replaceChildren(...groups.filter(({ childElementCount }) => childElementCount));
        episodeSelector.value = video.id;
        document.querySelector("#player-episodes").hidden = false;
    }

    async function controlQueue(video, action) {
        try {
            await videosApi[action](video.id);
            await refresh();
            showNotification(
                action === "pause"
                    ? "Conversão pausada."
                    : action === "cancel"
                      ? "Conversão cancelada."
                      : "Conversão adicionada novamente à fila.",
            );
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    async function showHistory(video) {
        historyTitle.textContent = `Histórico — ${video.titulo}`;
        historyList.textContent = "Carregando...";
        historyDialog.showModal();

        try {
            const entries = await videosApi.history(video.id);
            historyList.replaceChildren(...entries.map(createHistoryEntry));

            if (entries.length === 0) {
                historyList.textContent =
                    "Este vídeo não possui registros de processamento.";
            }
        } catch (error) {
            historyList.textContent = getErrorMessage(error);
        }
    }

    async function loadMarkers(videoId) {
        const markers = await videosApi.markers(videoId);
        if (activeVideo?.id !== videoId) return;
        markerList.replaceChildren(
            ...markers.map((marker) => createMarker(marker, videoId)),
        );

        if (markers.length === 0) {
            markerList.textContent = "Nenhum marcador nesta sessão.";
        }
    }

    function createMarker(marker, videoId) {
        const item = document.createElement("div");
        item.className = "marker-item";
        const seek = document.createElement("button");
        seek.type = "button";
        seek.className = "marker-item__seek";
        seek.textContent = `${formatMarkerTime(marker.timeSeconds)} — ${marker.title}`;
        seek.addEventListener("click", () => player.seekTo(marker.timeSeconds));
        item.append(seek);

        if (canEdit) {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "marker-item__delete";
            remove.setAttribute("aria-label", `Excluir marcador ${marker.title}`);
            remove.textContent = "×";
            remove.addEventListener("click", async () => {
                try {
                    await videosApi.deleteMarker(videoId, marker.id);
                    await loadMarkers(videoId);
                } catch (error) {
                    showNotification(getErrorMessage(error), "error");
                }
            });
            item.append(remove);
        }

        return item;
    }

    async function submitMarker(event) {
        event.preventDefault();

        if (!activeVideo) {
            return;
        }

        try {
            await videosApi.addMarker(activeVideo.id, {
                titulo: markerTitleInput.value,
                tempo_segundos: Number(markerTimeInput.value),
            });
            markerForm.reset();
            await loadMarkers(activeVideo.id);
            showNotification("Marcador adicionado.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    function connectProcessingEvents() {
        const source = new EventSource("/events");

        for (const type of ["completed", "failed"]) {
            source.addEventListener(type, (event) => {
                const payload = JSON.parse(event.data);
                const message =
                    type === "completed"
                        ? `${payload.title || "Vídeo"} terminou de processar.`
                        : `${payload.title || "Vídeo"} falhou no processamento.`;
                showNotification(message, type === "failed" ? "error" : "info");
                showSystemNotification(message);
                void refresh({ silent: true });
            });
        }
    }

    async function enableSystemNotifications() {
        if (!("Notification" in window)) {
            showNotification("Este navegador não oferece notificações.", "error");
            return;
        }

        const permission = await Notification.requestPermission();
        notificationsButton.textContent =
            permission === "granted" ? "Notificações ativas" : "Notificações";
    }

    function showSystemNotification(message) {
        if ("Notification" in window && Notification.permission === "granted") {
            new Notification("RPGStream", { body: message });
        }
    }

    function markWatched(videoId) {
        watchedIds.add(videoId);
        saveStoredIds(WATCHED_STORAGE_KEY, watchedIds);

        if (state.view === "nao_assistidos") {
            renderLibrary();
        }
    }

    function toggleFavorite(video) {
        const restoreFocus = document.activeElement?.classList.contains("video-action--favorite");
        if (favoriteIds.has(video.id)) {
            favoriteIds.delete(video.id);
        } else {
            favoriteIds.add(video.id);
        }

        saveStoredIds(FAVORITES_STORAGE_KEY, favoriteIds);
        renderLibrary();
        if (restoreFocus) {
            const button = grid.querySelector(`[data-video-id="${CSS.escape(video.id)}"] .video-action--favorite`);
            (button ?? gridTitle).focus({ preventScroll: true });
        }
    }

    function changeThumbnail(video) {
        thumbnailVideo = video;
        const suggestedTime = Math.round(
            Number(video.duracao_segundos ?? 0) * 0.1,
        );
        thumbnailTimeInput.value = String(suggestedTime);
        thumbnailTimeInput.max = String(
            Math.max(0, Math.ceil(video.duracao_segundos ?? 0) - 1),
        );
        thumbnailDialog.showModal();
        thumbnailTimeInput.focus();
    }

    async function submitThumbnail(event) {
        event.preventDefault();

        if (!thumbnailVideo) {
            return;
        }

        const timeSeconds = Number(thumbnailTimeInput.value);

        if (!Number.isFinite(timeSeconds) || timeSeconds < 0) {
            showNotification("Informe um momento válido.", "error");
            return;
        }

        try {
            await videosApi.updateThumbnail(thumbnailVideo.id, timeSeconds);
            thumbnailDialog.close();
            thumbnailVideo = null;
            await refresh();
            showNotification("Capa atualizada.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    function closeThumbnailDialog() {
        thumbnailDialog.close();
        thumbnailVideo = null;
    }

    function editVideo(video) {
        editingVideo = video;
        const categories = getCategories();
        const options = [
            { id: "", nome: "Sem categoria" },
            ...categories.map((category) => ({
                id: String(category.id),
                nome: category.nome,
            })),
        ].map((category) => {
            const option = document.createElement("option");
            option.value = category.id;
            option.textContent = category.nome;
            option.selected =
                category.id === String(video.categoria_id ?? "");
            return option;
        });

        editTitleInput.value = video.titulo;
        editCategorySelect.replaceChildren(...options);
        editEpisode.value = video.episodio_numero ?? "";
        editSynopsis.value = video.sinopse ?? "";
        updateEpisodeFields(editCategorySelect, editArc, editEpisode, String(video.arco_id ?? ""));
        synopsisControls.hidden = video.status !== "concluido";
        synopsisStatus.textContent = synopsisFormHint;
        synopsisButton.disabled = false;
        synopsisMinutes.disabled = false;
        synopsisMinutes.value = "30";
        editDialog.showModal();
        editTitleInput.focus();
    }

    async function submitEdit(event) {
        event.preventDefault();

        if (!editingVideo) {
            return;
        }

        const title = editTitleInput.value.trim();

        if (!title) {
            showNotification("Informe um título para o vídeo.", "error");
            return;
        }

        const categoryId = editCategorySelect.value
            ? Number(editCategorySelect.value)
            : null;

        try {
            await videosApi.update(editingVideo.id, {
                titulo: title,
                categoria_id: categoryId,
                arco_id: editArc.value || null,
                episodio_numero: editEpisode.value || null,
                sinopse: editSynopsis.value,
            });
            editDialog.close();
            editingVideo = null;
            await refresh();
            showNotification("Vídeo atualizado.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    function closeEditDialog() {
        editDialog.close();
    }

    async function suggestSynopsis() {
        if (!editingVideo) return;
        const id = editingVideo.id;
        const minutes = Number(synopsisMinutes.value);
        const request = ++synopsisRequest;
        synopsisStatus.textContent = "Analisando o trecho inicial e preparando a sinopse…";
        synopsisButton.disabled = true;
        synopsisMinutes.disabled = true;
        try {
            let job = await videosApi.generateSynopsis(id, minutes);
            while (job.state === "running" && request === synopsisRequest) {
                await new Promise((resolve) => setTimeout(resolve, 2500));
                if (request !== synopsisRequest) return;
                job = await videosApi.synopsisStatus(id, minutes);
            }
            if (request !== synopsisRequest) return;
            if (job.state !== "completed") throw new Error(job.error);
            editSynopsis.value = job.synopsis;
            synopsisStatus.textContent = "Rascunho inserido. Revise antes de salvar.";
        } catch (error) {
            if (request === synopsisRequest) synopsisStatus.textContent = getErrorMessage(error);
        } finally {
            if (request === synopsisRequest) {
                synopsisButton.disabled = false;
                synopsisMinutes.disabled = false;
            }
        }
    }

    async function deleteVideo(video) {
        if (
            !window.confirm(
                "Mover este vídeo para a lixeira? Ele poderá ser recuperado durante o prazo configurado.",
            )
        ) {
            return;
        }

        try {
            await videosApi.remove(video.id);
            favoriteIds.delete(video.id);
            watchedIds.delete(video.id);
            saveStoredIds(FAVORITES_STORAGE_KEY, favoriteIds);
            saveStoredIds(WATCHED_STORAGE_KEY, watchedIds);
            await refresh();
            showNotification("Vídeo movido para a lixeira.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        }
    }

    function updateProgress(value) {
        uploadProgress.hidden = false;
        uploadProgress.setAttribute("aria-valuenow", String(value));
        uploadProgressFill.style.width = `${value}%`;
        uploadStatus.textContent = `Enviando: ${value}%`;
    }

    async function submitUpload(event) {
        event.preventDefault();
        const formData = new FormData();
        const file = document.querySelector("#upload-file").files[0];

        if (!file) {
            showNotification("Selecione um arquivo de vídeo.", "error");
            return;
        }

        formData.append("video", file);
        formData.append(
            "titulo",
            document.querySelector("#upload-title-input").value,
        );
        formData.append(
            "categoria_id",
            uploadCategory.value,
        );
        formData.append("arco_id", uploadArc.value);
        formData.append("episodio_numero", uploadEpisode.value);

        uploadButton.disabled = true;

        try {
            const result = await videosApi.upload(formData, updateProgress);
            uploadStatus.textContent = "";
            uploadDialog.close();
            showNotification("Upload concluído. Vídeo adicionado à fila de conversão.");
            uploadForm.reset();
            state.sort = page === "series" ? "episodios" : "recentes";
            state.page = 1;
            sortSelect.value = state.sort;
            await refresh();

            const uploadedCard = grid.querySelector(
                `.video-card[data-video-id="${CSS.escape(result.videoId)}"]`,
            );
            uploadedCard?.scrollIntoView({ block: "center" });
        } catch (error) {
            uploadStatus.textContent = getErrorMessage(error);
            if (!uploadDialog.open) showNotification(getErrorMessage(error), "error");
        } finally {
            uploadButton.disabled = false;
            window.setTimeout(() => {
                uploadProgress.setAttribute("aria-valuenow", "0");
                uploadProgressFill.style.width = "0%";
                uploadProgress.hidden = true;
            }, 1_500);
        }
    }

    async function exportLibrary() {
        exportButton.disabled = true;

        try {
            const videos = await videosApi.list();
            const catalog = {
                exportedAt: new Date().toISOString(),
                categories: getCategories(),
                videos,
            };
            const blob = new Blob(
                [JSON.stringify(catalog, null, 2)],
                { type: "application/json" },
            );
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `rpgstream-catalogo-${new Date().toISOString().slice(0, 10)}.json`;
            link.click();
            URL.revokeObjectURL(url);
            showNotification("Catálogo exportado com sucesso.");
        } catch (error) {
            showNotification(getErrorMessage(error), "error");
        } finally {
            exportButton.disabled = false;
        }
    }

    return {
        async initialize() {
            uploadForm.addEventListener("submit", submitUpload);
            sortSelect.querySelector('[value="episodios"]').hidden = page !== "series";
            sortSelect.value = state.sort;
            viewFilter.value = state.view;
            uploadDialog.addEventListener("close", () => {
                uploadStatus.textContent = "";
            });
            document.querySelector('[data-open-dialog="upload-dialog"]').addEventListener("click", () => {
                const category = seriesId ?? activeVideo?.categoria_id;
                if (getCategories().some(({ id }) => id === category) && !uploadCategory.value) uploadCategory.value = String(category);
                updateEpisodeFields(uploadCategory, uploadArc, uploadEpisode, uploadArc.value || state.arc);
            });
            uploadCategory.addEventListener("change", () => updateEpisodeFields(uploadCategory, uploadArc, uploadEpisode));
            editCategorySelect.addEventListener("change", () => updateEpisodeFields(editCategorySelect, editArc, editEpisode));
            editDialog.addEventListener("close", () => {
                editingVideo = null;
                synopsisRequest += 1;
            });
            synopsisButton.addEventListener("click", () => void suggestSynopsis());
            episodeSelector.addEventListener("change", () => openWatchPage({ id: episodeSelector.value }));
            arcFilter.addEventListener("change", () => {
                state.arc = arcFilter.value;
                state.page = 1;
                renderLibrary();
            });
            document.querySelector("#focus-search").addEventListener("click", () => {
                if (page !== "library" && page !== "series") location.assign("/biblioteca?search=1");
                else searchInput.focus();
            });
            markerForm.hidden = !canEdit;
            markerCurrentButton.hidden = !canEdit;
            markerForm.addEventListener("submit", submitMarker);
            markerCurrentButton.addEventListener("click", () => {
                markerTimeInput.value = String(player.getCurrentTime());
                markerTitleInput.focus();
            });
            historyCloseButton.addEventListener("click", () =>
                historyDialog.close(),
            );
            notificationsButton.addEventListener(
                "click",
                enableSystemNotifications,
            );
            editForm.addEventListener("submit", submitEdit);
            editCancelButton.addEventListener("click", closeEditDialog);
            editCloseButton.addEventListener("click", closeEditDialog);
            thumbnailForm.addEventListener("submit", submitThumbnail);
            thumbnailCancelButton.addEventListener(
                "click",
                closeThumbnailDialog,
            );
            thumbnailCloseButton.addEventListener(
                "click",
                closeThumbnailDialog,
            );
            searchInput.addEventListener("input", () => {
                state.search = searchInput.value;
                state.page = 1;
                renderLibrary();
            });
            statusFilter.addEventListener("change", () => {
                state.status = statusFilter.value;
                state.page = 1;
                renderLibrary();
            });
            sortSelect.addEventListener("change", () => {
                state.sort = sortSelect.value;
                state.page = 1;
                renderLibrary();
            });
            viewFilter.addEventListener("change", () => {
                state.view = viewFilter.value;
                state.page = 1;
                renderLibrary();
            });
            refreshButton.addEventListener("click", () => void refresh());
            exportButton.addEventListener("click", () => void exportLibrary());
            previousPageButton.addEventListener("click", () => {
                state.page = Math.max(1, state.page - 1);
                renderLibrary();
                grid.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            nextPageButton.addEventListener("click", () => {
                state.page += 1;
                renderLibrary();
                grid.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible") {
                    void refresh({ silent: true });
                }
            });
            await refresh();
            if (watchId !== null) await playVideo(watchId);
            if (location.hash === "#biblioteca") document.getElementById("biblioteca").scrollIntoView();
            if (location.hash === "#rpgs" && page === "home") document.getElementById("rpgs").scrollIntoView();
            if (query.has("search") && page === "library") searchInput.focus();
            connectProcessingEvents();
        },

        refresh,
    };
}

function normalizeText(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("pt-BR")
        .trim();
}

function readStoredIds(key) {
    try {
        const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
        return new Set(Array.isArray(value) ? value : []);
    } catch {
        return new Set();
    }
}

function saveStoredIds(key, values) {
    try {
        window.localStorage.setItem(key, JSON.stringify([...values]));
    } catch {
        // A biblioteca continua funcionando sem persistência local.
    }
}

function createHistoryEntry(entry) {
    const article = document.createElement("article");
    article.className = `history-entry history-entry--${entry.level}`;
    const heading = document.createElement("div");
    heading.className = "history-entry__heading";
    const message = document.createElement("strong");
    message.textContent = entry.message;
    const date = document.createElement("time");
    date.textContent = new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "medium",
    }).format(new Date(entry.createdAt));
    heading.append(message, date);
    article.append(heading);

    if (entry.details) {
        const details = document.createElement("pre");
        details.textContent = entry.details;
        article.append(details);
    }

    return article;
}

function formatMarkerTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value)));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
        : `${minutes}:${String(remainder).padStart(2, "0")}`;
}
