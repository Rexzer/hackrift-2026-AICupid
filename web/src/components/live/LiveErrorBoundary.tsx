// If anything throws while the live stage renders, show a way back instead of a black page.
import { Component, type ReactNode } from "react";

interface Props {
  /** Name shown on the way back, e.g. "Mei Lin". */
  name: string;
  onBack: () => void;
  children: ReactNode;
}

export default class LiveErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Live date failed:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center" role="alert">
        <h1 className="ag-headline text-[28px]">Something went wrong.</h1>
        <p className="max-w-sm text-[16px] text-muted">The date stopped. Your other matches and your session count are fine.</p>
        <button onClick={this.props.onBack} className="ag-btn px-8">
          Back to {this.props.name}
        </button>
      </div>
    );
  }
}
