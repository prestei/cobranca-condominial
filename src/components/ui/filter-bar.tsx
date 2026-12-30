import type { FormEvent, ReactNode } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  Upload,
  User,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Select } from "@/components/ui/input";
import { PeriodInput, type PeriodValue } from "@/components/ui/period-input";

export type FilterOption = {
  value: string;
  label: string;
};

export type FilterSelectField = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  type?: "select";
  /** Duas colunas no mobile (`defaultMobile="grid"`). */
  mobileColSpan?: 2;
};

export type FilterDateField = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type: "date";
};

export type FilterPeriodField = {
  id: string;
  label: string;
  value: PeriodValue;
  onChange: (value: PeriodValue) => void;
  type: "period";
};

export type FilterNumberField = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type: "number";
  min?: number;
};

export type FilterField = FilterSelectField | FilterDateField | FilterPeriodField | FilterNumberField;

type FilterBarProps = {
  searchId?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  fields: FilterField[];
  onApply: () => void;
  onClear: () => void;
  applyLabel?: string;
  clearLabel?: string;
  /** Campo de busca apenas informativo (ex.: relatórios sem busca textual). */
  searchReadOnly?: boolean;
  /** Oculta o campo de busca (telas só com período ou filtros estruturados). */
  hideSearch?: boolean;
  /** `toolbar`: busca com ícone e selects compactos; mesma grade de 4 colunas e ações abaixo. */
  variant?: "default" | "toolbar";
  /** Mantido por compatibilidade; a grade unificada ignora proporções distintas. */
  toolbarLayout?: "flex" | "proportional";
  /** Layout mobile da fila de cobranças (somente &lt;768px). Desktop permanece toolbar. */
  toolbarMobile?: "fila";
  /** Variante mobile do layout `default`: grade 2 colunas em card (ex.: Inadimplência). */
  defaultMobile?: "grid";
  /** Colunas iguais no desktop (máx. 4). Use 3 quando houver busca + 2 filtros em container estreito. */
  desktopCols?: 2 | 3 | 4;
  /** `false` evita `<form>` aninhado quando o FilterBar está dentro de outro formulário (ex.: prévia no Sheet). */
  useFormElement?: boolean;
};

type FilterShellProps = {
  useFormElement: boolean;
  onApply: () => void;
  className?: string;
  children: ReactNode;
};

function FilterShell({ useFormElement, onApply, className, children }: FilterShellProps) {
  if (useFormElement) {
    return (
      <form
        className={className}
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          onApply();
        }}
      >
        {children}
      </form>
    );
  }

  return (
    <div
      role="search"
      className={className}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.defaultPrevented) return;
        const target = event.target;
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement
        ) {
          event.preventDefault();
          onApply();
        }
      }}
    >
      {children}
    </div>
  );
}

function applyButtonProps(useFormElement: boolean, onApply: () => void) {
  return useFormElement
    ? ({ type: "submit" as const })
    : ({ type: "button" as const, onClick: () => onApply() });
}

const desktopColsClassName: Record<2 | 3 | 4, string> = {
  2: "min-[768px]:grid-cols-2",
  3: "min-[768px]:grid-cols-3",
  4: "min-[768px]:grid-cols-4",
};

const fieldCellClass = "min-w-0 w-full";
const actionsRowClass =
  "col-span-full flex flex-wrap items-center justify-end gap-sm";

const filaMobileFieldIcons: Record<string, LucideIcon> = {
  condominio: Building2,
  situacao: AlertTriangle,
  re: User,
  retorno: RotateCcw,
};

const inadimplenciaMobileFieldIcons: Record<string, LucideIcon> = {
  periodo: Calendar,
  "data-base": Calendar,
  limite: Clock,
  condominio: Building2,
  unidade: Building2,
  administradora: Building2,
  cidade: MapPin,
  advogado: User,
  situacao: AlertTriangle,
  origem: Upload,
};

function FilaMobileFieldLabel({ icon, htmlFor, children }: { icon: LucideIcon; htmlFor: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="flex min-w-0 items-center gap-0.5 text-label-sm leading-tight text-primary-container"
    >
      <Icon icon={icon} size="sm" className="size-3.5 shrink-0 text-on-surface-variant" aria-hidden />
      <span className="min-w-0 truncate">{children}</span>
    </label>
  );
}

export function FilterBar({
  searchId = "filter-search",
  searchValue,
  onSearchChange,
  searchLabel = "Buscar",
  searchPlaceholder = "Buscar...",
  fields,
  onApply,
  onClear,
  applyLabel = "Filtrar",
  clearLabel = "Limpar",
  searchReadOnly = false,
  hideSearch = false,
  variant = "default",
  toolbarLayout: _toolbarLayout = "flex",
  toolbarMobile,
  defaultMobile,
  desktopCols = 4,
  useFormElement = true,
}: FilterBarProps) {
  void _toolbarLayout;
  const fieldsGridClass = `grid grid-cols-1 gap-md min-[480px]:grid-cols-2 ${desktopColsClassName[desktopCols]}`;
  const searchInputClass = searchReadOnly
    ? "h-control! cursor-not-allowed bg-surface-subtle text-on-surface-variant"
    : "h-control!";
  /** Sobrescreve o `pl` padrão de `formControlClassName` quando há ícone absoluto à esquerda. */
  const searchInputWithIconClass = `${searchInputClass} !pl-[calc(var(--spacing-md)+1.125rem)]`;
  const filtrarButtonProps = applyButtonProps(useFormElement, onApply);

  function renderFieldControl(field: FilterField, options?: { toolbarPrefix?: boolean }) {
    const useToolbarPrefix = options?.toolbarPrefix ?? variant === "toolbar";
    if (field.type === "date" || field.type === "number") {
      return (
        <Input
          id={field.id}
          type={field.type}
          inputMode={field.type === "number" ? "numeric" : undefined}
          min={field.type === "number" ? field.min : undefined}
          className="h-control!"
          value={field.value}
          onChange={(event) => field.onChange(event.target.value)}
        />
      );
    }
    if (field.type === "period") {
      return (
        <PeriodInput id={field.id} className="h-control!" value={field.value} onChange={field.onChange} />
      );
    }
    return (
      <Select
        id={field.id}
        className="h-control!"
        value={field.value}
        prefixLabel={useToolbarPrefix ? field.label : undefined}
        onChange={(event) => field.onChange(event.target.value)}
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    );
  }

  if (variant === "toolbar") {
    const toolbarDesktopGridClass =
      "hidden min-w-0 w-full max-w-full min-[768px]:grid min-[768px]:grid-cols-2 min-[768px]:gap-md min-[1024px]:grid-cols-4 min-[768px]:rounded-xl min-[768px]:border min-[768px]:border-border-subtle min-[768px]:bg-surface-card min-[768px]:p-md min-[768px]:shadow-card";

    const desktopToolbar = (
      <FilterShell useFormElement={useFormElement} onApply={onApply} className={toolbarDesktopGridClass}>
        {!hideSearch ? (
          <div className={`relative ${fieldCellClass}`}>
            <label htmlFor={searchId} className="sr-only">
              {searchLabel}
            </label>
            <Icon
              icon={Search}
              size="sm"
              className="pointer-events-none absolute top-1/2 left-[calc(var(--spacing-md)-2px)] -translate-y-1/2 text-on-surface-variant"
              aria-hidden
            />
            <Input
              id={searchId}
              className={searchInputWithIconClass}
              value={searchValue}
              readOnly={searchReadOnly}
              aria-readonly={searchReadOnly}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
            />
          </div>
        ) : null}

        {fields.map((field) => (
          <div key={field.id} className={fieldCellClass}>
            <label htmlFor={field.id} className="sr-only">
              {field.label}
            </label>
            {renderFieldControl(field)}
          </div>
        ))}

        <div className={actionsRowClass}>
          <Button type="button" variant="surface" size="sm" onClick={onClear}>
            <Icon icon={RotateCcw} size="sm" />
            {clearLabel}
          </Button>
          <Button size="sm" {...filtrarButtonProps}>
            <Icon icon={Filter} size="sm" />
            {applyLabel}
          </Button>
        </div>
      </FilterShell>
    );

    if (toolbarMobile !== "fila") {
      return (
        <FilterShell
          useFormElement={useFormElement}
          onApply={onApply}
          className={`${fieldsGridClass} min-w-0 w-full max-w-full rounded-xl border border-border-subtle bg-surface-card p-md shadow-card`}
        >
          {!hideSearch ? (
            <div className={`relative ${fieldCellClass}`}>
              <label htmlFor={searchId} className="sr-only">
                {searchLabel}
              </label>
              <Icon
                icon={Search}
                size="sm"
                className="pointer-events-none absolute top-1/2 left-[calc(var(--spacing-md)-2px)] -translate-y-1/2 text-on-surface-variant"
                aria-hidden
              />
              <Input
                id={searchId}
                className={searchInputWithIconClass}
                value={searchValue}
                readOnly={searchReadOnly}
                aria-readonly={searchReadOnly}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={searchPlaceholder}
              />
            </div>
          ) : null}

          {fields.map((field) => (
            <div key={field.id} className={fieldCellClass}>
              <label htmlFor={field.id} className="sr-only">
                {field.label}
              </label>
              {renderFieldControl(field)}
            </div>
          ))}

          <div className={actionsRowClass}>
            <Button type="button" variant="surface" size="sm" onClick={onClear}>
              <Icon icon={RotateCcw} size="sm" />
              {clearLabel}
            </Button>
            <Button size="sm" {...filtrarButtonProps}>
              <Icon icon={Filter} size="sm" />
              {applyLabel}
            </Button>
          </div>
        </FilterShell>
      );
    }

    const mobileSearchId = `${searchId}-mobile`;

    return (
      <>
        <FilterShell
          useFormElement={useFormElement}
          onApply={onApply}
          className="flex flex-col gap-sm rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:hidden"
        >
          {!hideSearch ? (
            <div className="flex flex-col gap-xs">
              <FilaMobileFieldLabel icon={Building2} htmlFor={mobileSearchId}>
                {searchLabel === "Buscar" ? "Condomínio" : searchLabel}
              </FilaMobileFieldLabel>
              <div className="relative">
                <Icon
                  icon={Search}
                  size="sm"
                  className="pointer-events-none absolute top-1/2 left-[calc(var(--spacing-md)-2px)] -translate-y-1/2 text-on-surface-variant"
                  aria-hidden
                />
                <Input
                  id={mobileSearchId}
                  className={searchInputWithIconClass}
                  value={searchValue}
                  readOnly={searchReadOnly}
                  aria-readonly={searchReadOnly}
                  onChange={(event) => onSearchChange(event.target.value)}
                  placeholder={searchPlaceholder}
                />
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-sm">
            {fields.map((field) => {
              const fieldIcon = filaMobileFieldIcons[field.id] ?? Building2;
              return (
                <div key={field.id} className="flex min-w-0 flex-col gap-xs">
                  <FilaMobileFieldLabel icon={fieldIcon} htmlFor={`${field.id}-mobile`}>
                    {field.label}
                  </FilaMobileFieldLabel>
                  {field.type === "date" || field.type === "number" ? (
                    renderFieldControl({ ...field, id: `${field.id}-mobile` }, { toolbarPrefix: false })
                  ) : field.type === "period" ? (
                    renderFieldControl({ ...field, id: `${field.id}-mobile` }, { toolbarPrefix: false })
                  ) : (
                    <Select
                      id={`${field.id}-mobile`}
                      className="h-control!"
                      value={field.value}
                      onChange={(event) => field.onChange(event.target.value)}
                    >
                      {field.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-stretch gap-sm">
            <Button
              type="button"
              variant="surface"
              size="sm"
              className="min-h-11 flex-[0.92]"
              onClick={onClear}
            >
              <Icon icon={RotateCcw} size="sm" />
              {clearLabel}
            </Button>
            <Button size="sm" className="min-h-11 flex-1" {...filtrarButtonProps}>
              <Icon icon={Filter} size="sm" />
              {applyLabel}
            </Button>
          </div>
        </FilterShell>
        {desktopToolbar}
      </>
    );
  }

  const desktopDefaultForm = (
    <FilterShell
      useFormElement={useFormElement}
      onApply={onApply}
      className={
        defaultMobile === "grid"
          ? `hidden min-[768px]:grid ${desktopColsClassName[desktopCols]} min-[768px]:gap-md min-[768px]:rounded-lg min-[768px]:border min-[768px]:border-border-subtle min-[768px]:bg-surface-subtle min-[768px]:p-md`
          : `${fieldsGridClass} min-w-0 w-full max-w-full rounded-lg border border-border-subtle bg-surface-subtle p-md`
      }
    >
      {!hideSearch ? (
        <div className={fieldCellClass}>
          <FormField label={searchLabel} htmlFor={searchId}>
            <Input
              id={searchId}
              className={searchInputClass}
              value={searchValue}
              readOnly={searchReadOnly}
              aria-readonly={searchReadOnly}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
            />
          </FormField>
        </div>
      ) : null}

      {fields.map((field) => (
        <div key={field.id} className={fieldCellClass}>
          <FormField label={field.label} htmlFor={field.id}>
            {renderFieldControl(field)}
          </FormField>
        </div>
      ))}

      <div className={actionsRowClass}>
        <Button type="button" variant="surface" size="sm" onClick={onClear}>
          <Icon icon={RotateCcw} size="sm" />
          {clearLabel}
        </Button>
        <Button size="sm" {...filtrarButtonProps}>
          <Icon icon={Filter} size="sm" />
          {applyLabel}
        </Button>
      </div>
    </FilterShell>
  );

  if (defaultMobile !== "grid") {
    return desktopDefaultForm;
  }

  const mobileSearchId = `${searchId}-mobile`;

  return (
    <>
      <FilterShell
        useFormElement={useFormElement}
        onApply={onApply}
        className="flex flex-col gap-sm rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:hidden"
      >
        {!hideSearch ? (
          <div className="flex flex-col gap-xs">
            <FilaMobileFieldLabel icon={Search} htmlFor={mobileSearchId}>
              {searchLabel}
            </FilaMobileFieldLabel>
            <Input
              id={mobileSearchId}
              className={searchInputClass}
              value={searchValue}
              readOnly={searchReadOnly}
              aria-readonly={searchReadOnly}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-sm">
          {fields.map((field) => {
            const fieldIcon = inadimplenciaMobileFieldIcons[field.id] ?? Building2;
            const spanFull = field.type === "period" || ("mobileColSpan" in field && field.mobileColSpan === 2);
            return (
              <div
                key={field.id}
                className={`flex min-w-0 flex-col gap-xs${spanFull ? " col-span-2" : ""}`}
              >
                <FilaMobileFieldLabel icon={fieldIcon} htmlFor={`${field.id}-mobile`}>
                  {field.label}
                </FilaMobileFieldLabel>
                {renderFieldControl({ ...field, id: `${field.id}-mobile` }, { toolbarPrefix: false })}
              </div>
            );
          })}
        </div>

        <div className="flex items-stretch gap-sm">
          <Button type="button" variant="surface" size="sm" className="min-h-11 flex-[0.92]" onClick={onClear}>
            <Icon icon={RotateCcw} size="sm" />
            {clearLabel}
          </Button>
          <Button size="sm" className="min-h-11 flex-1" {...filtrarButtonProps}>
            <Icon icon={Filter} size="sm" />
            {applyLabel}
          </Button>
        </div>
      </FilterShell>
      {desktopDefaultForm}
    </>
  );
}
