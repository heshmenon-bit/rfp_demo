import { STATUS_LABEL, type RfpStatus } from "../types";

export default function StatusBadge({ status }: { status: RfpStatus }) {
  return <span className={`status-badge status-${status}`}>{STATUS_LABEL[status]}</span>;
}
