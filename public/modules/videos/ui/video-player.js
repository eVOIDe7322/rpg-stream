const resumeThreshold = 5;
const endingThreshold = 10;

function storageKey(videoId) {
    return `rpgstream:playback:${videoId}`;
}

function readSavedPosition(videoId) {
    try {
        const value = Number(window.localStorage.getItem(storageKey(videoId)));
        return Number.isFinite(value) ? value : 0;
    } catch {
        return 0;
    }
}

export function readResumePosition(video) {
    const position = readSavedPosition(video.id);
    return position > resumeThreshold && position < video.duracao_segundos - endingThreshold
        ? position
        : 0;
}

export function createVideoPlayer({
    wrapper,
    videoElement,
    titleElement,
    onPlaybackStarted = () => {},
}) {
    let hls;
    let activeVideoId = null;
    let lastSavedSecond = -1;
    let reportedPlayback = false;

    function savePosition() {
        if (!activeVideoId || videoElement.ended || videoElement.currentTime <= 0 || !Number.isFinite(videoElement.currentTime)) {
            return;
        }

        const second = Math.floor(videoElement.currentTime);

        if (second === lastSavedSecond) {
            return;
        }

        lastSavedSecond = second;

        try {
            window.localStorage.setItem(
                storageKey(activeVideoId),
                String(videoElement.currentTime),
            );
        } catch {
            // A reprodução continua mesmo se o armazenamento estiver indisponível.
        }
    }

    function clearSavedPosition() {
        if (!activeVideoId) {
            return;
        }

        try {
            window.localStorage.removeItem(storageKey(activeVideoId));
        } catch {
            // Ignora bloqueios de armazenamento do navegador.
        }
    }

    videoElement.addEventListener("timeupdate", savePosition);
    videoElement.addEventListener("pause", savePosition);
    videoElement.addEventListener("ended", clearSavedPosition);
    window.addEventListener("pagehide", savePosition);
    videoElement.addEventListener("playing", () => {
        if (!reportedPlayback && activeVideoId !== null) {
            reportedPlayback = true;
            onPlaybackStarted(activeVideoId);
        }
    });

    function unloadSource() {
        videoElement.onloadedmetadata = null;
        videoElement.pause();
        hls?.destroy();
        hls = undefined;
        if (videoElement.hasAttribute("src")) {
            videoElement.removeAttribute("src");
            videoElement.load();
        }
    }

    function startPlayback() {
        void videoElement.play().catch(() => {
            // Os controles nativos continuam disponíveis se o navegador bloquear o autoplay.
        });
    }

    function loadSource(source) {
        if (window.Hls?.isSupported()) {
            hls = new window.Hls();
            hls.loadSource(source);
            hls.attachMedia(videoElement);
            hls.on(window.Hls.Events.MANIFEST_PARSED, startPlayback);
            return;
        }

        if (videoElement.canPlayType("application/vnd.apple.mpegurl")) {
            videoElement.src = source;
            startPlayback();
            return;
        }

        throw new Error("Este navegador não oferece suporte à reprodução HLS.");
    }

    return {
        play(video) {
            savePosition();
            activeVideoId = null;
            unloadSource();
            activeVideoId = video.id;
            lastSavedSecond = -1;
            reportedPlayback = false;
            titleElement.textContent = video.titulo;

            const savedPosition = readSavedPosition(video.id);
            videoElement.onloadedmetadata = () => {
                videoElement.onloadedmetadata = null;
                if (
                    savedPosition > resumeThreshold &&
                    savedPosition < videoElement.duration - endingThreshold
                ) {
                    videoElement.currentTime = savedPosition;
                }
            };
            loadSource(
                video.caminho_playlist ??
                    `/videos/${encodeURIComponent(video.id)}/playlist.m3u8`,
            );
            wrapper.hidden = false;
        },

        getCurrentTime() {
            return Number(videoElement.currentTime.toFixed(1));
        },

        seekTo(timeSeconds) {
            videoElement.currentTime = Number(timeSeconds);
            startPlayback();
        },
    };
}
