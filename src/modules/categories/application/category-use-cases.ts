import {
    DomainValidationError,
    EntityNotFoundError,
} from '../../../shared/domain/errors.js';
import { Category } from '../domain/category.js';
import { CategoryArtwork, CategoryRepository } from '../domain/category-repository.js';

export interface CategoryDto {
    readonly id: number;
    readonly nome: string;
    readonly descricao: string;
    readonly imagem_fundo: string | null;
}

export class ManageArcs {
    constructor(private readonly categories: CategoryRepository) {}

    list() {
        return this.categories.listArcs();
    }

    async save(categoryId: number, arcId: number | null, name: unknown, order: unknown): Promise<void> {
        const title = typeof name === 'string' ? name.trim() : '';
        if (!title || title.length > 120 || typeof order !== 'number' || !Number.isSafeInteger(order) || order < 1) {
            throw new DomainValidationError('Informe um nome de até 120 caracteres e uma ordem positiva.');
        }
        if (arcId === null) {
            if (!await this.categories.findById(categoryId)) {
                throw new EntityNotFoundError('RPG não encontrado.');
            }
            await this.categories.addArc(categoryId, title, order);
        } else if (!await this.categories.updateArc(categoryId, arcId, title, order)) {
            throw new EntityNotFoundError('Arco não encontrado.');
        }
    }

    async remove(categoryId: number, arcId: number): Promise<void> {
        if (!await this.categories.deleteArc(categoryId, arcId)) {
            throw new EntityNotFoundError('Arco não encontrado.');
        }
    }
}

function toDto(category: Category): CategoryDto {
    return {
        id: category.id as number,
        nome: category.name,
        descricao: category.description,
        imagem_fundo: category.imageVersion === null ? null : `/categorias/${category.id}/imagem?v=${category.imageVersion}`,
    };
}

export class CreateCategory {
    constructor(private readonly categories: CategoryRepository) {}

    async execute(name: string, description?: unknown, artwork?: CategoryArtwork): Promise<CategoryDto> {
        const category = await this.categories.add(Category.create(name, description), artwork);
        return toDto(category);
    }
}

export class ListCategories {
    constructor(private readonly categories: CategoryRepository) {}

    async execute(): Promise<CategoryDto[]> {
        const categories = await this.categories.findAll();
        return categories.map(toDto);
    }

    async artwork(id: number): Promise<CategoryArtwork> {
        const artwork = await this.categories.findArtwork(id);
        if (!artwork) throw new EntityNotFoundError('Imagem de fundo não encontrada.');
        return artwork;
    }
}

export class RenameCategory {
    constructor(private readonly categories: CategoryRepository) {}

    async execute(id: number, name: string, description?: unknown, artwork?: CategoryArtwork | null): Promise<void> {
        const category = await this.categories.findById(id);

        if (!category) {
            throw new EntityNotFoundError('Categoria não encontrada.');
        }

        category.update(name, description);
        await this.categories.save(category, artwork);
    }
}

export class DeleteCategory {
    constructor(private readonly categories: CategoryRepository) {}

    async execute(id: number): Promise<void> {
        const deleted = await this.categories.deleteAndUnassignVideos(id);

        if (!deleted) {
            throw new EntityNotFoundError('Categoria não encontrada.');
        }
    }
}
