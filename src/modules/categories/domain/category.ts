import { DomainValidationError } from '../../../shared/domain/errors.js';

export class Category {
    private constructor(
        public readonly id: number | null,
        private categoryName: string,
        private categoryDescription: string,
        public readonly imageVersion: number | null,
    ) {}

    static create(name: string, description: unknown = ''): Category {
        return new Category(null, Category.normalizeName(name), Category.normalizeDescription(description), null);
    }

    static restore(id: number, name: string, description = '', imageVersion: number | null = null): Category {
        return new Category(id, Category.normalizeName(name), description, imageVersion);
    }

    get name(): string {
        return this.categoryName;
    }

    get description(): string {
        return this.categoryDescription;
    }

    update(name: string, description?: unknown): void {
        const normalizedName = Category.normalizeName(name);
        if (description !== undefined) this.categoryDescription = Category.normalizeDescription(description);
        this.categoryName = normalizedName;
    }

    private static normalizeDescription(description: unknown): string {
        if (typeof description !== 'string' || description.trim().length > 1000) {
            throw new DomainValidationError('A descrição deve ter até 1.000 caracteres.');
        }
        return description.trim();
    }

    private static normalizeName(name: string): string {
        const normalizedName =
            typeof name === 'string' ? name.trim() : '';

        if (!normalizedName) {
            throw new DomainValidationError(
                'Nome da categoria é obrigatório.',
            );
        }

        return normalizedName;
    }
}
