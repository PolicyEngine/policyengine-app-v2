## Styling conventions

1. **No CSS modules**: Don't use `.module.css` files. Use Tailwind CSS with the `tw:` prefix and shadcn/ui components.

2. **Use design tokens**: Import colors, spacing, and typography from `@/designTokens` for consistency.

3. **Tailwind classes**: Use Tailwind utility classes with `tw:` prefix for styling. Use shadcn/ui components from `@/components/ui` for common UI patterns.

4. **Component structure**: Split complex components into smaller, modular files for better maintainability. For example, a sidebar should have separate files for logo, nav items, sections, etc.

5. **Colors that a hover changes**: Set the resting color with a class (`tw:text-gray-400`), not in `style`: an inline color overrides the hover class, so the hover doesn't show. This also holds for a `Button`, whose variants have hover classes. In `app/`, ESLint reports it (`no-restricted-syntax` in `app/eslint.config.js`) when the hover class and the `style` property are both written on the element. It doesn't see a class name or a whole `style` object held in a variable, or a hover class inside a shared component other than `Button`.

The files in `app/src/components/article/` are an exception to 1, 2 and 3 and to the shadcn/ui rules below: the website compiles them too, so they import tokens by relative path and use inline styles, with no Tailwind classes or shadcn/ui components (see `repository-guidance.md`).

## File organisation

- Components should be modular and split into logical sub-components
- Group related components in folders (e.g., `sidebar/` folder for all sidebar-related components)
- Keep component files focused and single-purpose

## shadcn/ui usage

- Use shadcn/ui components from `@/components/ui` for common patterns (Button, Input, Label, Tooltip, etc.)
- Use Tailwind utility classes with `tw:` prefix for custom styling
- Use design tokens from `@/designTokens` for custom values
