import { isMyGo } from "mygo-runtime";
import { DefaultService } from "./mygo";

export async function copyText(text: string): Promise<void> {
  if (isMyGo()) await DefaultService.copyText(text);
  else await navigator.clipboard.writeText(text);
}
