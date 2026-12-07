const STATUS_PRESENTATION = {
    concluido: { label: "Pronto", icon: "▶" },
    aguardando: { label: "Na fila", icon: "…" },
    processando: { label: "Processando", icon: "" },
    pausado: { label: "Pausado", icon: "Ⅱ" },
    cancelado: { label: "Cancelado", icon: "×" },
    erro: { label: "Com erro", icon: "!" },
};

const cardSignatures = new WeakMap();

function createAction(label, modifier, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `video-action video-action--${modifier}`;
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

function createThumbnail(video, onPlay, resumeProgress = 0) {
    const thumbnail = document.createElement("button");
    thumbnail.type = "button";
    thumbnail.className = "video-thumbnail";
    const presentation = STATUS_PRESENTATION[video.status];

    if (video.status === "concluido") {
        thumbnail.setAttribute("aria-label", `Reproduzir ${video.titulo}`);

        const image = document.createElement("img");
        image.className = "video-thumbnail__image";
        image.src = thumbnailSource(video);
        image.alt = "";
        image.loading = "lazy";
        image.addEventListener("error", () => {
            image.remove();
            thumbnail.classList.add("video-thumbnail--fallback");
        });
        thumbnail.append(image);
        thumbnail.addEventListener("click", () => onPlay(video));

        const duration = formatDuration(video.duracao_segundos);
        if (duration) {
            const label = document.createElement("span");
            label.className = "video-thumbnail__duration";
            label.textContent = duration;
            thumbnail.append(label);
        }
    } else {
        thumbnail.disabled = true;
        thumbnail.setAttribute("aria-label", presentation.label);
    }

    const statusIcon = document.createElement("span");
    statusIcon.className = `video-thumbnail__status video-thumbnail__status--${video.status}`;
    statusIcon.setAttribute("aria-hidden", "true");
    statusIcon.textContent = presentation.icon;
    thumbnail.append(statusIcon);

    if (video.status === "processando" || resumeProgress > 0) {
        const progress = document.createElement("span");
        progress.className = "video-thumbnail__progress";
        progress.classList.toggle("video-thumbnail__progress--resume", resumeProgress > 0);
        progress.setAttribute("aria-hidden", "true");

        const fill = document.createElement("span");
        fill.className = "video-thumbnail__progress-fill";
        fill.style.width = `${Math.max(0, Math.min(100, resumeProgress || video.progresso || 0))}%`;
        progress.append(fill);
        thumbnail.append(progress);
    }

    return thumbnail;
}

function createVideoCard(video, actions) {
    const card = document.createElement("article");
    card.className = `video-card video-card--${video.status}`;
    card.dataset.videoId = video.id;

    const information = document.createElement("div");
    information.className = "video-card__information";

    const heading = document.createElement("div");
    heading.className = "video-card__heading";

    const title = document.createElement("h3");
    title.className = "video-card__title";
    title.textContent = video.titulo;
    title.title = video.titulo;

    const status = document.createElement("span");
    status.className = `video-status video-status--${video.status}`;
    status.textContent =
        video.status === "processando"
            ? `${Math.round(video.progresso ?? 0)}%`
            : STATUS_PRESENTATION[video.status].label;
    heading.append(title);

    const metadata = document.createElement("p");
    metadata.className = "video-card__metadata";
    metadata.textContent = [
        actions.categoryName(video) || "Sem categoria",
        formatResolution(video.largura, video.altura),
        formatFileSize(video.tamanho_bytes),
        formatDate(video.data_upload),
    ].filter(Boolean).join(" • ");

    const favorite = createAction(
        actions.isFavorite(video.id) ? "★" : "☆",
        "favorite",
        () => actions.onToggleFavorite(video),
    );
    favorite.setAttribute("aria-label", `Favoritar ${video.titulo}`);
    favorite.setAttribute("aria-pressed", String(actions.isFavorite(video.id)));
    favorite.title = actions.isFavorite(video.id) ? "Remover dos favoritos" : "Adicionar aos favoritos";
    heading.append(favorite);
    information.append(heading, metadata);

    if (video.sinopse) {
        const synopsis = document.createElement("p");
        synopsis.className = "video-card__synopsis";
        synopsis.textContent = video.sinopse;
        information.append(synopsis);
    }

    if (video.status !== "concluido") {
        information.append(status);
    }

    if (video.status === "erro") {
        const error = document.createElement("p");
        error.className = "video-card__error";
        error.textContent =
            video.mensagem_erro || "Não foi possível processar este vídeo.";
        information.append(error);
    }

    const actionBar = document.createElement("div");
    actionBar.className = "video-card__actions";
    if (video.status === "concluido" && actions.canEdit) {
        actionBar.append(
            createAction("Capa", "thumbnail", () =>
                actions.onChangeThumbnail(video),
            ),
        );
    }

    if (actions.canEdit && ["processando", "aguardando"].includes(video.status)) {
        actionBar.append(
            createAction("Pausar", "pause", () => actions.onPause(video)),
            createAction("Cancelar", "cancel", () => actions.onCancel(video)),
        );
    }

    if (
        actions.canEdit &&
        ["pausado", "cancelado", "erro"].includes(video.status)
    ) {
        actionBar.append(
            createAction("Retomar", "resume", () => actions.onResume(video)),
        );
    }

    if (video.status !== "concluido" || video.progresso > 0) {
        actionBar.append(
            createAction("Histórico", "history", () => actions.onHistory(video)),
        );
    }

    if (actions.canEdit) {
        actionBar.append(
            createAction("Editar", "edit", () => actions.onEdit(video)),
            createAction("Excluir", "delete", () => actions.onDelete(video)),
        );
    }
    if (actionBar.childElementCount) {
        const menu = document.createElement("details");
        menu.className = "video-card__menu";
        menu.dataset.dismissOutside = "";
        const trigger = document.createElement("summary");
        trigger.className = "icon-button";
        trigger.textContent = "⋯";
        trigger.setAttribute("aria-label", `Mais opções para ${video.titulo}`);
        actionBar.addEventListener("click", (event) => {
            if (event.target.closest("button")) {
                menu.open = false;
                if (!document.querySelector("dialog[open]")) {
                    trigger.focus({ preventScroll: true });
                }
            }
        });
        menu.append(trigger, actionBar);
        heading.append(menu);
    }

    card.append(createThumbnail(video, actions.onPlay), information);
    return card;
}

export function renderVideoGrid(container, emptyState, videos, actions) {
    const currentCards = new Map([...container.children].map((card) => [card.dataset.videoId, card]));
    for (const [index, video] of videos.entries()) {
        const current = currentCards.get(video.id);
        const signature = JSON.stringify([video, actions.isFavorite(video.id), actions.categoryName(video)]);
        const card = cardSignatures.get(current) === signature ? current : createVideoCard(video, actions);
        cardSignatures.set(card, signature);
        if (current && current !== card) {
            current.replaceWith(card);
        }
        if (container.children[index] !== card) {
            container.insertBefore(card, container.children[index] ?? null);
        }
    }
    while (container.children.length > videos.length) {
        container.lastElementChild.remove();
    }
    emptyState.hidden = videos.length > 0;
}

export function createResumeCard(video, progress, onPlay) {
    const card = document.createElement("article");
    card.className = "watch-shelf__item";
    const title = document.createElement("h3");
    title.textContent = video.titulo;
    title.title = video.titulo;
    const thumbnail = createThumbnail(video, onPlay, progress);
    thumbnail.setAttribute("aria-label", `Continuar ${video.titulo}`);
    card.append(thumbnail, title);
    return card;
}

export function thumbnailSource(video) {
    return video.caminho_thumbnail ?? `/videos/${encodeURIComponent(video.id)}/thumbnail.jpg`;
}

export function formatDuration(value) {
    const totalSeconds = Math.round(Number(value));

    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
        return "";
    }

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return hours > 0
        ? `${hours}h ${String(minutes).padStart(2, "0")}min`
        : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatResolution(width, height) {
    return width && height ? `${width}×${height}` : "";
}

function formatFileSize(value) {
    const bytes = Number(value);

    if (!Number.isFinite(bytes) || bytes <= 0) {
        return "";
    }

    const units = ["B", "KB", "MB", "GB", "TB"];
    const exponent = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1,
    );
    const amount = bytes / 1024 ** exponent;
    return `${amount.toLocaleString("pt-BR", {
        maximumFractionDigits: exponent > 1 ? 1 : 0,
    })} ${units[exponent]}`;
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
        ? ""
        : new Intl.DateTimeFormat("pt-BR").format(date);
}
