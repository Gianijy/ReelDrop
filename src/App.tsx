import { MainApp } from '@/components/MainApp';
import { PopoverApp } from '@/components/popover/PopoverApp';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const isPopover = params.get('window') === 'popover';

  return isPopover ? <PopoverApp /> : <MainApp />;
}

export default App;
