import { Category } from './category.js';

export interface Arc {
    readonly id: number;
    readonly categoria_id: number;
    readonly nome: string;
    readonly ordem: number;
}

export interface CategoryArtwork {
    readonly data: Buffer;
    readonly type: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface CategoryRepository {
    add(category: Category, artwork?: CategoryArtwork): Promise<Category>;
    findAll(): Promise<Category[]>;
    findById(id: number): Promise<Category | null>;
    save(category: Category, artwork?: CategoryArtwork | null): Promise<void>;
    findArtwork(id: number): Promise<CategoryArtwork | null>;
    deleteAndUnassignVideos(id: number): Promise<boolean>;
    listArcs(): Promise<Arc[]>;
    addArc(categoryId: number, name: string, order: number): Promise<void>;
    updateArc(categoryId: number, arcId: number, name: string, order: number): Promise<boolean>;
    deleteArc(categoryId: number, arcId: number): Promise<boolean>;
}
