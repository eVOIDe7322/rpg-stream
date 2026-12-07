export function renderManagerList(container, categories, { onEdit, onDelete }) {
    const rows = categories.map((category) => {
        const row = document.createElement("div");
        row.className = "category-manager-list__row";
        const name = document.createElement("span");
        name.textContent = category.ordem ? `${category.ordem}. ${category.nome}` : category.nome;
        row.append(name);

        for (const [label, action] of [["Editar", onEdit], ["Excluir", onDelete]]) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "button button--secondary";
            button.textContent = label;
            button.setAttribute("aria-label", `${label} ${category.nome}`);
            button.addEventListener("click", () => action(category));
            row.append(button);
        }

        return row;
    });

    container.replaceChildren(...rows);
}

export function renderCategoryOptions(select, categories) {
    const selected = select.value;
    const withoutCategory = new Option("Sem RPG", "");
    const options = categories.map(
        (category) => new Option(category.nome, String(category.id)),
    );

    select.replaceChildren(withoutCategory, ...options);
    select.value = categories.some(({ id }) => String(id) === selected) ? selected : "";
}
