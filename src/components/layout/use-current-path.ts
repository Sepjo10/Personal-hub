"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Ruta actual para resaltar el menú, calculada siempre en el navegador.
 * Con Cache Components, el menú forma parte del "esqueleto" que Next.js genera
 * por adelantado, y ese HTML puede llevar otra sección resaltada. React no
 * corrige las clases distintas al hidratar, así que al abrir la app en frío
 * "Inicio" podía quedarse sin resaltar. Aquí devolvemos "" (ninguna sección) durante la
 * hidratación y, justo después, la ruta real: React vuelve a pintar el menú bien.
 */
export function useCurrentPath(): string {
  const pathname = usePathname();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? pathname : "";
}
