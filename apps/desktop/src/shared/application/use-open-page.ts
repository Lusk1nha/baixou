import { useGateway } from './use-gateway';

/** Opens a store page in the default browser, through the gateway (the desktop app only opens known links). */
export function useOpenPage() {
  const gateway = useGateway();
  return (url: string) => void gateway.openPage(url);
}
