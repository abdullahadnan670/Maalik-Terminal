import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import enMessages from "../../messages/en.json";
import urMessages from "../../messages/ur.json";

export default getRequestConfig(async () => {
  const locale = (await cookies()).get("locale")?.value === "ur" ? "ur" : "en";

  return {
    locale,
    messages: locale === "ur" ? urMessages : enMessages,
    timeZone: "Asia/Karachi",
  };
});
