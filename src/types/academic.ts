export type Subject = {
  id: string;
  name: string;
  code?: string;
  professor?: string;
  topics: string[]; // temas en orden; el total es el 100 %
  classTopic: number; // tema por el que va la clase (0 = sin empezar)
  myTopic: number; // tema por el que voy yo
  periodStart?: string;
  periodEnd?: string;
  active: boolean;
};

export type ClassSession = {
  id: string;
  subjectId: string;
  weekday: number; // 0 = lunes
  start: string; // "HH:MM"
  end: string;
  room?: string;
};

export type AcademicDate = {
  id: string;
  subjectId?: string;
  title: string;
  kind: "exam" | "deadline";
  date: string;
  time?: string;
  done: boolean;
  topics: number[]; // números de tema (1 = primero) que entran
  reminders: number[]; // minutos de antelación de cada aviso
};

export type ApplicationStatus = "pending" | "sent" | "interview" | "accepted" | "rejected";

export type JobApplication = {
  id: string;
  company: string;
  position: string;
  status: ApplicationStatus;
  appliedOn?: string;
  url?: string;
  interviews: string[]; // fechas ISO
  nextStep?: string;
  notes?: string;
};
