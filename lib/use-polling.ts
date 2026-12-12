import { useEffect } from "react";

// Calls `load` immediately and then every `ms` milliseconds while the component is mounted.
export function usePolling(load: () => Promise<void>, ms = 4000) {
  useEffect(() => {
    let stopped = false;
    const run = async () => {
      if (!stopped) await load();
    };
    run();
    const id = setInterval(run, ms);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [load, ms]);
}
