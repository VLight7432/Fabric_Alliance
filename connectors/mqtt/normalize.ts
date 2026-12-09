type MachineMessage = {
  external_machine_id?: unknown;
  availability?: unknown;
  status?: unknown;
  title?: unknown;
  process?: unknown;
  machine?: unknown;
  description?: unknown;
  stale_after_hours?: unknown;
  confirmed_at?: unknown;
};

const statusMapping: Record<string, string> = {
  available: "immediate",
  unavailable: "unavailable",
  maintenance: "unavailable",
};

export function normalizeMachineMessage(message: MachineMessage) {
  const externalMachineId = typeof message.external_machine_id === "string"
    ? message.external_machine_id.trim()
    : "";
  const rawAvailability = typeof message.availability === "string"
    ? message.availability
    : typeof message.status === "string"
      ? statusMapping[message.status]
      : undefined;
  if (!externalMachineId || !rawAvailability) throw new Error("mqtt_machine_identity_or_availability_missing");
  if (!["immediate", "two_weeks", "one_month", "unavailable"].includes(rawAvailability)) {
    throw new Error("mqtt_availability_invalid");
  }
  return {
    external_machine_id: externalMachineId,
    availability: rawAvailability,
    title: typeof message.title === "string" ? message.title : undefined,
    process: typeof message.process === "string" ? message.process : undefined,
    machine: typeof message.machine === "string" ? message.machine : undefined,
    description: typeof message.description === "string" ? message.description : undefined,
    stale_after_hours: message.stale_after_hours === undefined ? 24 : Number(message.stale_after_hours),
    confirmed_at: typeof message.confirmed_at === "string" ? message.confirmed_at : new Date().toISOString(),
  };
}
