import { getToday } from "@/lib/today";
import { getUniversityData } from "./university-data";
import { UniversityBoard } from "./university-board";

/** Universidad (servidor): carga asignaturas con sus temas y exámenes/entregas. */
export async function UniversityView() {
  const today = await getToday();
  const { subjects, dates } = await getUniversityData();
  return <UniversityBoard subjects={subjects} dates={dates} today={today} />;
}
