import { Router } from 'express';
import multer from 'multer';
import { asyncHandler } from '../../../../shared/presentation/http/async-handler.js';
import { CategoryController } from './category-controller.js';

export function createCategoryRouter(controller: CategoryController): Router {
    const router = Router();
    const uploadArtwork = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 3 },
    }).single('imagem');

    router.post('/', uploadArtwork, asyncHandler(controller.create));
    router.get('/', asyncHandler(controller.list));
    router.get('/arcos', asyncHandler(controller.listArcs));
    router.get('/:id/imagem', asyncHandler(controller.artwork));
    router.post('/:id/arcos', asyncHandler(controller.saveArc));
    router.patch('/:id/arcos/:arcId', asyncHandler(controller.saveArc));
    router.delete('/:id/arcos/:arcId', asyncHandler(controller.deleteArc));
    router.patch('/:id', uploadArtwork, asyncHandler(controller.rename));
    router.delete('/:id', asyncHandler(controller.delete));

    return router;
}
