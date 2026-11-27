"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { reportErrorToSystem } from "@/lib/errorTracker";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class GlobalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    reportErrorToSystem(error, {
      componentStack: errorInfo.componentStack || undefined,
      severity: "critical",
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center p-4 bg-background text-foreground font-arabic">
          <div className="max-w-md w-full p-8 rounded-3xl bg-card border border-border shadow-2xl text-center flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-accent/12 border border-accent/25 flex items-center justify-center text-accent mb-5">
              <AlertTriangle className="w-8 h-8" />
            </div>
            
            <h2 className="text-xl font-black text-foreground mb-2">
              حدث خطأ غير متوقع
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed mb-6">
              تم تسجيل تفاصيل هذا الخطأ آلياً في مركز المراقبة لدى الإدارة وسنعمل على معالجته فوراً.
            </p>

            {this.state.error?.message && (
              <div className="w-full p-3 rounded-xl bg-secondary border border-border text-left font-mono text-[11px] text-destructive overflow-x-auto mb-6">
                {this.state.error.message}
              </div>
            )}

            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 py-3 px-4 rounded-xl bg-primary hover:brightness-110 text-primary-foreground font-black text-xs flex items-center justify-center gap-2 transition shadow-sm"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </button>
              <Link
                href="/"
                className="flex-1 py-3 px-4 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <Home className="w-4 h-4" />
                <span>الرئيسية</span>
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
