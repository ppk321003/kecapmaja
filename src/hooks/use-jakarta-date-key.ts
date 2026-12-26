import { useEffect, useState } from "react";
import { getJakartaDateKey } from "@/lib/dashboard-announcement-schedule";

export function useJakartaDateKey(): string {
  const [dateKey, setDateKey] = useState(() => getJakartaDateKey());

  useEffect(() => {
    const interval = window.setInterval(() => {
      const nextDateKey = getJakartaDateKey();
      setDateKey((currentDateKey) =>
        currentDateKey === nextDateKey ? currentDateKey : nextDateKey
      );
    }, 60_000);

    return () => window.clearInterval(interval);
  }, []);

  return dateKey;
}
