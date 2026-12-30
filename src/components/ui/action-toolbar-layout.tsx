"use client";

import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";

type ToolbarActionComponent = { toolbarSecondary?: boolean };

function isToolbarSecondaryComponent(type: unknown): boolean {
  return typeof type === "function" && Boolean((type as ToolbarActionComponent).toolbarSecondary);
}

const desktopToolbarClass =
  "min-[768px]:flex min-[768px]:w-auto min-[768px]:flex-row min-[768px]:flex-wrap min-[768px]:items-center min-[768px]:justify-end min-[768px]:gap-md";

const actionSlotClass =
  "min-w-0 w-full [&_button]:box-border [&_button]:w-full min-[768px]:w-auto min-[768px]:[&_button]:w-auto";

function flattenActionChildren(nodes: ReactNode): ReactElement[] {
  const items: ReactElement[] = [];
  Children.forEach(nodes, (child) => {
    if (child == null || child === false) return;
    if (isValidElement(child) && child.type === Fragment) {
      items.push(...flattenActionChildren(child.props.children));
      return;
    }
    if (
      isValidElement(child) &&
      typeof child.type === "string" &&
      (child.type === "div" || child.type === "span")
    ) {
      const inner = flattenActionChildren(child.props.children);
      if (inner.length > 0) {
        items.push(...inner);
        return;
      }
    }
    if (isValidElement(child)) {
      items.push(child);
    }
  });
  return items;
}

function isPrimaryToolbarAction(element: ReactElement): boolean {
  if (element.type === Button) {
    const variant = (element.props as { variant?: string }).variant ?? "primary";
    return variant === "primary" || variant === "secondary";
  }
  return false;
}

function isKnownSecondaryToolbarAction(element: ReactElement): boolean {
  if (isToolbarSecondaryComponent(element.type)) return true;
  if (element.type === Button) {
    const variant = (element.props as { variant?: string }).variant ?? "primary";
    return variant !== "primary" && variant !== "secondary";
  }
  return false;
}

function partitionToolbarActions(items: ReactElement[]) {
  const primary = items.filter(isPrimaryToolbarAction);
  const secondary = items.filter((item) => !isPrimaryToolbarAction(item));

  if (items.length === 3 && primary.length === 1) {
    return { topRow: secondary, bottomRow: primary };
  }
  if (items.length === 3 && primary.length === 0) {
    return { topRow: items.slice(0, 2), bottomRow: items.slice(2) };
  }
  if (items.length === 3 && primary.length > 1) {
    const bottom = primary[primary.length - 1];
    const top = items.filter((item) => item !== bottom);
    return { topRow: top, bottomRow: [bottom] };
  }

  return { topRow: items, bottomRow: [] as ReactElement[] };
}

type ActionToolbarLayoutProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Toolbar de 1–N ações: no mobile, 2 botões ficam lado a lado (50% cada);
 * com 3, os dois secundários em cima e o principal em baixo (100%).
 */
export function ActionToolbarLayout({ children, className }: ActionToolbarLayoutProps) {
  const items = flattenActionChildren(children);
  if (items.length === 0) return null;

  if (items.length === 1) {
    return (
      <div className={`flex w-full shrink-0 justify-stretch min-[768px]:w-auto min-[768px]:justify-end ${className ?? ""}`}>
        <div className={actionSlotClass}>{items[0]}</div>
      </div>
    );
  }

  if (items.length === 2) {
    return (
      <div
        className={`grid w-full shrink-0 grid-cols-2 gap-sm ${desktopToolbarClass} ${className ?? ""}`}
      >
        {items.map((item, index) => (
          <div key={index} className={actionSlotClass}>
            {item}
          </div>
        ))}
      </div>
    );
  }

  const { topRow, bottomRow } = partitionToolbarActions(items);

  if (bottomRow.length === 0) {
    return (
      <div
        className={`grid w-full shrink-0 grid-cols-2 gap-sm ${desktopToolbarClass} ${className ?? ""}`}
      >
        {items.map((item, index) => (
          <div key={index} className={actionSlotClass}>
            {item}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`grid w-full shrink-0 grid-cols-2 gap-sm ${desktopToolbarClass} ${className ?? ""}`}
    >
      {topRow.map((item, index) => (
        <div key={`top-${index}`} className={actionSlotClass}>
          {item}
        </div>
      ))}
      {bottomRow.map((item, index) => (
        <div key={`bottom-${index}`} className={`col-span-2 ${actionSlotClass}`}>
          {item}
        </div>
      ))}
    </div>
  );
}

export { flattenActionChildren, isKnownSecondaryToolbarAction, isPrimaryToolbarAction };