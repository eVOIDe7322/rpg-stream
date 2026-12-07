import { createResumeCard, formatDuration, thumbnailSource } from "./video-grid.js";
import { readResumePosition } from "./video-player.js";

export function createSeriesShowcase({ page, seriesId, listOnly, getCategories, getArcs, compareEpisodes, savedSeries, saveSeries, onPlay, onEdit, canEdit }) {
    const hero = document.querySelector("#featured");
    const heroArt = hero.querySelector(".featured__art");
    const heroPlay = document.querySelector("#featured-play");
    const heroDetails = document.querySelector("#featured-details");
    const heroBrowse = document.querySelector("#featured-browse");
    const shelf = document.querySelector("#rpgs");
    const shelfTitle = document.querySelector("#series-title");
    const shelfList = document.querySelector("#series-list");
    const shelfViewport = shelfList.parentElement;
    const shelfEmpty = document.querySelector("#series-empty");
    const previous = document.querySelector("#series-previous");
    const next = document.querySelector("#series-next");
    const resumeShelf = document.querySelector("#continue-watching");
    const resumeList = document.querySelector("#continue-list");
    const dialog = document.querySelector("#series-dialog");
    const dialogArt = dialog.querySelector(".series-dialog__art");
    const dialogPlay = document.querySelector("#series-dialog-play");
    const dialogFavorite = document.querySelector("#series-dialog-favorite");
    const dialogEdit = document.querySelector("#series-dialog-edit");
    const dialogArc = document.querySelector("#series-dialog-arc");
    const dialogEpisodes = document.querySelector("#series-dialog-episodes");
    const dialogEmpty = document.querySelector("#series-dialog-empty");
    let entries = new Map();
    let featured = null;
    let openSeriesId = null;
    let shelfSignature = "";
    let resumeSignature = "";
    let dialogSignature = "";
    let returnFocus = null;

    hero.hidden = listOnly || !["series", "home"].includes(page);
    heroPlay.addEventListener("click", () => playFirst(featured));
    heroDetails.addEventListener("click", () => openDetails(featured.category.id));
    previous.addEventListener("click", () => scrollShelf(-1));
    next.addEventListener("click", () => scrollShelf(1));
    shelfList.addEventListener("scroll", updateShelfButtons, { passive: true });
    new ResizeObserver(updateShelfButtons).observe(shelfList);

    dialogEdit.hidden = !canEdit;
    dialogEdit.addEventListener("click", () => onEdit(entries.get(openSeriesId).category));
    dialogPlay.addEventListener("click", () => playFirst(entries.get(openSeriesId)));
    dialogArc.addEventListener("change", () => renderEpisodes(entries.get(openSeriesId)));
    dialogFavorite.addEventListener("click", () => {
        if (savedSeries.has(openSeriesId)) savedSeries.delete(openSeriesId);
        else savedSeries.add(openSeriesId);
        saveSeries();
        renderFavoriteButton();
        renderShelf();
    });
    dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) return;
        const { top, bottom, left, right } = dialog.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
        openSeriesId = null;
        dialogSignature = "";
        if (!returnFocus?.isConnected) shelfTitle.focus({ preventScroll: true });
    });

    function playFirst(entry) {
        const video = entry && firstPlayable(entry);
        if (video) onPlay(video);
    }

    function firstPlayable({ episodes }) {
        const ready = episodes.filter(({ status }) => status === "concluido").sort(compareEpisodes);
        return ready.find((video) => readResumePosition(video)) ?? ready[0];
    }

    function renderHero() {
        const entry = featured;
        const category = entry?.category;
        const play = entry && firstPlayable(entry);
        const label = document.querySelector("#featured-label");
        label.textContent = page === "home" ? "RPG em destaque" : "Série de RPG";
        label.hidden = !entry;
        document.querySelector("#featured-title").textContent = category?.nome ?? (page === "series" ? "RPG não encontrado" : "RPGStream");
        setText("#featured-description", category?.descricao);
        setText("#featured-meta", entry ? seriesMetadata(entry) : "");
        heroPlay.hidden = !play;
        heroPlay.querySelector("span").textContent = play && readResumePosition(play) ? "Continuar" : "Assistir";
        heroDetails.hidden = !entry || page !== "home";
        heroBrowse.hidden = Boolean(entry) && page === "home";
        heroBrowse.href = page === "series" ? "#biblioteca" : "#rpgs";
        heroBrowse.textContent = page === "series" ? "Ver episódios" : "Explorar RPGs";
        for (const button of hero.querySelectorAll("[data-open-dialog]")) {
            button.hidden = !(entry && page === "series" && canEdit);
        }
        if (page === "series" && category) document.title = `${category.nome} · RPGStream`;
        setArtwork(heroArt, category?.imagem_fundo, entry?.cover, true);
    }

    function renderShelf() {
        if (page !== "home") return;
        const available = [...entries.values()].filter(({ category }) => !listOnly || savedSeries.has(category.id));
        const signature = JSON.stringify(available.map(({ category, cover, episodes }) => [category.id, category.nome, category.imagem_fundo, cover, episodes.length]));
        if (signature === shelfSignature) return;
        shelfSignature = signature;
        shelf.hidden = false;
        shelfTitle.textContent = listOnly ? "Minha lista" : "RPGs";
        shelfList.hidden = available.length === 0;
        shelfEmpty.hidden = available.length > 0;
        shelfEmpty.textContent = listOnly ? "Abra um RPG e adicione-o à sua lista para encontrar aqui." : "Nenhum RPG cadastrado.";
        shelfList.replaceChildren(...available.map((entry) => createSeriesCard(entry)));
        updateShelfButtons();
    }

    function createSeriesCard({ category, cover, episodes }) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "series-card";
        button.setAttribute("aria-haspopup", "dialog");
        button.dataset.seriesId = String(category.id);
        const art = document.createElement("span");
        art.className = "series-card__art";
        art.setAttribute("aria-hidden", "true");
        setArtwork(art, category.imagem_fundo, cover);
        const title = document.createElement("strong");
        title.textContent = category.nome;
        const count = document.createElement("span");
        count.textContent = formatCount(episodes.length, "episódio", "episódios");
        button.append(art, title, count);
        button.addEventListener("click", () => openDetails(category.id));
        return button;
    }

    function updateShelfButtons() {
        const end = shelfList.scrollWidth - shelfList.clientWidth;
        const hasBefore = shelfList.scrollLeft >= 2;
        const hasAfter = shelfList.scrollLeft < end - 2;
        previous.hidden = next.hidden = end < 2;
        previous.disabled = !hasBefore;
        next.disabled = !hasAfter;
        shelfViewport.toggleAttribute("data-more-before", hasBefore);
        shelfViewport.toggleAttribute("data-more-after", hasAfter);
    }

    function scrollShelf(direction) {
        const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
        shelfList.scrollBy({ left: direction * shelfList.clientWidth * 0.85, behavior: smooth ? "smooth" : "auto" });
    }

    function openDetails(id) {
        if (!entries.has(id)) return;
        openSeriesId = id;
        returnFocus = document.activeElement;
        dialogArc.value = "";
        renderDetails();
        dialog.showModal();
        dialog.scrollTop = 0;
    }

    function renderFavoriteButton() {
        const saved = savedSeries.has(openSeriesId);
        dialogFavorite.setAttribute("aria-pressed", String(saved));
        dialogFavorite.querySelector("span").textContent = saved ? "✓" : "+";
    }

    function renderDetails() {
        const entry = entries.get(openSeriesId);
        if (!entry) {
            if (dialog.open) dialog.close();
            return;
        }
        const arcs = getArcs(openSeriesId);
        const signature = JSON.stringify([entry, arcs]);
        if (dialogSignature === signature) return;
        dialogSignature = signature;
        const play = firstPlayable(entry);
        dialogPlay.hidden = !play;
        dialogPlay.querySelector("span").textContent = play && readResumePosition(play) ? "Continuar" : "Assistir";
        renderFavoriteButton();
        document.querySelector("#series-dialog-page").href = `/series/${openSeriesId}`;
        document.querySelector("#series-dialog-title").textContent = entry.category.nome;
        setText("#series-dialog-meta", seriesMetadata(entry));
        setText("#series-dialog-description", entry.category.descricao);
        setArtwork(dialogArt, entry.category.imagem_fundo, entry.cover, true);

        const selected = dialogArc.value;
        dialogArc.replaceChildren(new Option("Todos os arcos", ""), ...arcs.map(({ id, nome }) => new Option(nome, String(id))));
        if (arcs.length && entry.episodes.some(({ arco_id }) => arco_id == null)) {
            dialogArc.append(new Option("Sem arco", "sem-arco"));
        }
        if ([...dialogArc.options].some(({ value }) => value === selected)) dialogArc.value = selected;
        document.querySelector("#series-dialog-arc-field").hidden = arcs.length === 0;
        renderEpisodes(entry);
    }

    function renderEpisodes(entry) {
        const filter = dialogArc.value;
        const arcs = getArcs(entry.category.id);
        const episodes = entry.episodes.filter(({ arco_id }) => !filter || (arco_id == null ? filter === "sem-arco" : String(arco_id) === filter)).sort(compareEpisodes);
        dialogEpisodes.replaceChildren(...episodes.map((video) => createEpisodeRow(video, arcs, onPlay)));
        dialogEmpty.hidden = episodes.length > 0;
        dialogEmpty.textContent = filter ? "Nenhum episódio neste arco." : "Este RPG ainda não tem episódios.";
    }

    function seriesMetadata({ category, episodes }) {
        const arcs = getArcs(category.id);
        return [formatCount(episodes.length, "episódio", "episódios"), arcs.length ? formatCount(arcs.length, "arco", "arcos") : ""].filter(Boolean).join(" • ");
    }

    function renderResume(videos) {
        const resumable = videos.filter(({ status, categoria_id }) => status === "concluido" && (page !== "series" || categoria_id === seriesId))
            .map((video) => ({ video, position: readResumePosition(video) }))
            .filter(({ position }) => position > 0);
        const signature = JSON.stringify(resumable.map(({ video, position }) => [video.id, video.titulo, video.duracao_segundos, thumbnailSource(video), Math.floor(position)]));
        if (signature !== resumeSignature) {
            resumeSignature = signature;
            resumeList.replaceChildren(...resumable.map(({ video, position }) => createResumeCard(video, 100 * position / video.duracao_segundos, onPlay)));
        }
        resumeShelf.hidden = listOnly || !resumable.length;
    }

    return {
        render(videos) {
            if (!["home", "series"].includes(page)) return;
            entries = new Map(getCategories().map((category) => [category.id, { category, episodes: [], cover: null }]));
            for (const video of videos) {
                const entry = entries.get(video.categoria_id);
                if (!entry) continue;
                entry.episodes.push(video);
                if (video.status === "concluido" && !entry.cover) entry.cover = thumbnailSource(video);
            }
            const latest = videos.find(({ categoria_id, status }) => status === "concluido" && entries.has(categoria_id));
            featured = page === "series" ? entries.get(seriesId) : entries.get(latest?.categoria_id) ?? entries.values().next().value;
            if (!listOnly) renderHero();
            renderShelf();
            renderResume(videos);
            if (dialog.open) renderDetails();
        },
    };
}

function createEpisodeRow(video, arcs, onPlay) {
    const row = document.createElement("li");
    const ready = video.status === "concluido";
    const content = document.createElement(ready ? "button" : "div");
    content.className = "series-episode";
    const number = document.createElement("span");
    number.className = "series-episode__number";
    number.textContent = video.episodio_numero ?? "";
    const thumb = document.createElement("span");
    thumb.className = "series-episode__thumb";
    if (ready) {
        content.type = "button";
        content.addEventListener("click", () => onPlay(video));
        setArtwork(thumb, thumbnailSource(video));
        const play = document.createElement("span");
        play.className = "play-icon series-episode__play";
        play.setAttribute("aria-hidden", "true");
        thumb.append(play);
    }
    const info = document.createElement("span");
    info.className = "series-episode__info";
    const title = document.createElement("strong");
    title.textContent = video.titulo;
    const meta = document.createElement("span");
    const arcName = arcs.find(({ id }) => id === video.arco_id)?.nome;
    const state = ready ? formatDuration(video.duracao_segundos)
        : { aguardando: "Na fila", processando: "Em processamento", pausado: "Pausado", erro: "Com erro", cancelado: "Cancelado" }[video.status];
    meta.textContent = [arcName, state].filter(Boolean).join(" • ");
    if (meta.textContent) info.append(title, meta);
    else info.append(title);
    if (video.sinopse) {
        const synopsis = document.createElement("span");
        synopsis.className = "series-episode__synopsis";
        synopsis.textContent = video.sinopse;
        info.append(synopsis);
    }
    content.append(number, thumb, info);
    row.append(content);
    return row;
}

function setArtwork(container, source, fallback, eager = false) {
    const key = JSON.stringify([source, fallback]);
    if (container.dataset.artwork === key) return;
    container.dataset.artwork = key;
    container.querySelector("img")?.remove();
    if (!source && !fallback) return;
    const image = new Image();
    image.alt = "";
    image.loading = eager ? "eager" : "lazy";
    if (eager) image.fetchPriority = "high";
    if (source && fallback && source !== fallback) image.addEventListener("error", () => {
        image.addEventListener("error", () => image.remove(), { once: true });
        image.src = fallback;
    }, { once: true });
    else image.addEventListener("error", () => image.remove(), { once: true });
    image.src = source || fallback;
    container.prepend(image);
}

function setText(selector, value) {
    const element = document.querySelector(selector);
    element.textContent = value ?? "";
    element.hidden = !value;
}

function formatCount(count, singular, plural) {
    return `${count} ${count === 1 ? singular : plural}`;
}
