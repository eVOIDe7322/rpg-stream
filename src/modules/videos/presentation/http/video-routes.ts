import { RequestHandler, Router } from 'express';
import { EpisodeSynopsis } from '../../infrastructure/media/episode-synopsis.js';
import { asyncHandler } from '../../../../shared/presentation/http/async-handler.js';
import { requireRoles } from '../../../../shared/presentation/http/access-control.js';
import { VideoController } from './video-controller.js';

export function createVideoRouter(
    controller: VideoController,
    uploadSingleVideo: RequestHandler,
    synopsis: EpisodeSynopsis,
): Router {
    const router = Router();

    router.get('/', asyncHandler(controller.list));
    router.get('/trash', requireRoles('admin'), asyncHandler(controller.trash));
    router.post(
        '/upload',
        uploadSingleVideo,
        asyncHandler(controller.upload),
    );
    router.patch(
        '/:id/thumbnail',
        asyncHandler(controller.updateThumbnail),
    );
    router.post('/:id/pause', asyncHandler(controller.pause));
    router.post('/:id/resume', asyncHandler(controller.resume));
    router.post('/:id/cancel', asyncHandler(controller.cancel));
    router.get('/:id/history', asyncHandler(controller.history));
    router.post('/:id/sinopse-ia', asyncHandler(async (request, response) => {
        response.status(202).json(await synopsis.start(request.params.id, request.body?.minutos));
    }));
    router.get('/:id/sinopse-ia', requireRoles('admin', 'editor'), (request, response) => {
        const job = synopsis.status(request.params.id, request.query.minutos);
        if (job) response.json(job);
        else response.status(404).json({ error: 'Nenhuma geração de sinopse encontrada.' });
    });
    router.get('/:id/markers', asyncHandler(controller.listMarkers));
    router.post('/:id/markers', asyncHandler(controller.addMarker));
    router.delete(
        '/:id/markers/:markerId',
        asyncHandler(controller.deleteMarker),
    );
    router.post(
        '/:id/restore',
        requireRoles('admin'),
        asyncHandler(controller.restore),
    );
    router.delete(
        '/:id/purge',
        requireRoles('admin'),
        asyncHandler(controller.purge),
    );
    router.get('/:id', asyncHandler(controller.details));
    router.patch('/:id', asyncHandler(controller.update));
    router.delete('/:id', asyncHandler(controller.delete));

    return router;
}
