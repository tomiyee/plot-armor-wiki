import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

type MainScrollAreaProps = {
  /** Element to render. Use `"div"` when the routes inside render their own `<main>`. */
  as?: "main" | "div";
} & ComponentPropsWithoutRef<"main">;

/**
 * Page-level scroll container and target of the root layout's "Skip to content"
 * link. The focusable element must be the one that scrolls: focusing an
 * ancestor leaves PageDown, Space and the arrow keys with nothing to scroll.
 * Render exactly one per page.
 *
 * @example
 * <MainScrollArea>
 *   <PageContainer>…</PageContainer>
 * </MainScrollArea>
 */
export function MainScrollArea(props: MainScrollAreaProps) {
  const { as: Component = "main", className, ...rest } = props;
  return (
    <Component
      id="main-content"
      tabIndex={-1}
      className={cn("flex-1 min-h-0 overflow-y-auto outline-none", className)}
      {...rest}
    />
  );
}
