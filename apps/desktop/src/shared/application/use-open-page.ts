import { useGateway } from './use-gateway';

/** Opens a store page in the default browser, through the gateway (the desktop app only opens known links). */
export function useOpenPage() {
  const gateway = useGateway();
  return (url: string) => void gateway.openPage(url);
}

/** Opens the author's portfolio in the default browser. */
export function useOpenAuthorPage() {
  const gateway = useGateway();
  return () => void gateway.openAuthorPage();
}
