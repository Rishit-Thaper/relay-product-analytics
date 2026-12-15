export default function FormIssue({ message }: { message?: string }) {
  return message ? <span className="form-issue" role="alert">{message}</span> : null;
}
