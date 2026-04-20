import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const apiClient = axios.create({
  baseURL: API,
  withCredentials: true,
});

export const phaseLabel = (phase) => ({
  NOT_STARTED: "STAND BY",
  DEPRIVATION: "DEPRIVATION",
  PRIMING: "PRIMING",
  POMODORO: "EXECUTION",
  BREAK: "PHYSICAL BREAK",
  COMPLETE: "COMPLETE",
}[phase] || phase);

export const fmtTime = (s) => {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};
