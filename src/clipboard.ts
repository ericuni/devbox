import { isMyGo } from "mygo-runtime";
import { DemoService } from "./mygo";

export async function copyText(text: string): Promise<void> {
  if (isMyGo()) await DemoService.copyText(text);
  else await navigator.clipboard.writeText(text);
}
