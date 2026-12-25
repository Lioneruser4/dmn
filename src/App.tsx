import { ErrorBoundary } from './components/ErrorBoundary';
import { DominoGame } from './components/DominoGame';

export default function App() {
  return (
    <ErrorBoundary>
      <DominoGame />
    </ErrorBoundary>
  );
}
