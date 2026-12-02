/** Errors carry a stable code and a message written for the person using the app. */
export type ConnectorErrorCode =
  | "invalid-url"
  | "unreachable"
  | "timeout"
  | "not-comfyui"
  | "http-error"
  | "package-invalid"
  | "not-ready"
  | "binding-failed"
  | "modified"
  | "not-found";

export class ConnectorError extends Error {
  constructor(
    readonly code: ConnectorErrorCode,
    message: string,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "ConnectorError";
  }
}
