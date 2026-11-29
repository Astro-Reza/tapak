import { Component, type ReactNode } from "react";

export class ScreenBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-start gap-sm p-xl">
        <p className="t-label-m text-danger">This screen hit an error</p>
        <p className="t-body-s text-fg-secondary">{this.state.error.message}</p>
        <button type="button" className="t-label-m text-fg underline" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}
