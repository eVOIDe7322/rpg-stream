import { Request, Response } from 'express';
import {
    CreateCategory,
    DeleteCategory,
    ListCategories,
    ManageArcs,
    RenameCategory,
} from '../../application/category-use-cases.js';
import { DomainValidationError } from '../../../../shared/domain/errors.js';
import { CategoryArtwork } from '../../domain/category-repository.js';

function readArtwork(file?: Express.Multer.File): CategoryArtwork | undefined {
    if (!file) return undefined;
    const data = file.buffer;
    if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { data, type: 'image/jpeg' };
    if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { data, type: 'image/png' };
    if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return { data, type: 'image/webp' };
    throw new DomainValidationError('Escolha uma imagem JPG, PNG ou WebP.');
}

function parseCategoryId(value: string): number {
    const id = Number(value);

    if (!Number.isInteger(id) || id < 1) {
        throw new DomainValidationError('ID de categoria inválido.');
    }

    return id;
}

export class CategoryController {
    constructor(
        private readonly createCategory: CreateCategory,
        private readonly listCategories: ListCategories,
        private readonly renameCategory: RenameCategory,
        private readonly deleteCategory: DeleteCategory,
        private readonly arcs: ManageArcs,
    ) {}

    create = async (request: Request, response: Response): Promise<void> => {
        const category = await this.createCategory.execute(
            request.body?.nome,
            request.body?.descricao,
            readArtwork(request.file),
        );
        response.status(201).json(category);
    };

    list = async (_request: Request, response: Response): Promise<void> => {
        response.json(await this.listCategories.execute());
    };

    artwork = async (request: Request, response: Response): Promise<void> => {
        const artwork = await this.listCategories.artwork(parseCategoryId(request.params.id));
        response.set('Cache-Control', 'private, no-cache');
        response.set('X-Content-Type-Options', 'nosniff');
        response.type(artwork.type).send(artwork.data);
    };

    rename = async (request: Request, response: Response): Promise<void> => {
        await this.renameCategory.execute(
            parseCategoryId(request.params.id),
            request.body?.nome,
            request.body?.descricao,
            readArtwork(request.file) ?? (request.body?.remover_imagem === '1' ? null : undefined),
        );
        response.json({ message: 'Categoria renomeada com sucesso.' });
    };

    listArcs = async (_request: Request, response: Response): Promise<void> => {
        response.json(await this.arcs.list());
    };

    saveArc = async (request: Request, response: Response): Promise<void> => {
        const arcId = request.params.arcId ? parseCategoryId(request.params.arcId) : null;
        await this.arcs.save(parseCategoryId(request.params.id), arcId, request.body?.nome, request.body?.ordem);
        response.status(204).end();
    };

    deleteArc = async (request: Request, response: Response): Promise<void> => {
        await this.arcs.remove(parseCategoryId(request.params.id), parseCategoryId(request.params.arcId));
        response.status(204).end();
    };

    delete = async (request: Request, response: Response): Promise<void> => {
        await this.deleteCategory.execute(
            parseCategoryId(request.params.id),
        );
        response.json({
            message:
                "Categoria removida. Os vídeos vinculados agora estão em 'Sem Categoria'.",
        });
    };
}
