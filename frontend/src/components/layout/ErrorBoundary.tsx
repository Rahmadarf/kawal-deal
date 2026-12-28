import { Component, type ErrorInfo, type ReactNode } from "react";
import { Error500Page } from "@/pages/ErrorPage";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Kesalahan runtime pada antarmuka.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[KawalDeal ErrorBoundary]", error, info.componentStack);
  }

  handleResetHome = () => {
    window.history.replaceState({}, document.title, "/");
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (this.state.hasError) {
      return (
        <Error500Page
          detail={this.state.errorMessage}
          onGoHome={this.handleResetHome}
          onRetry={() => window.location.reload()}
        />
      );
    }
    return this.props.children;
  }
}
