import { useState } from "react";
import { analyzeRequest, AnalyzeClientError } from "./api/analyze";
import type { ProcessedAnalysis, DecisionItem } from "./shared/outputs";
import InputScreen from "./components/InputScreen";
import ReviewScreen from "./components/ReviewScreen";
import OutputsTabs from "./components/OutputsTabs";
import QuoteCheckDemo from "./components/QuoteCheckDemo";

type Stage = "input" | "review" | "outputs";

const MIN_CHARS = 10;
const MAX_CHARS = 3000;

export default function App() {
  const [stage, setStage] = useState<Stage>("input");
  const [requestText, setRequestText] = useState("");
  const [analysis, setAnalysis] = useState<ProcessedAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; retryInSeconds: number | null } | null>(
    null
  );

  const runAnalysis = async (text: string) => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await analyzeRequest(text);
      setAnalysis(response);
      setStage("review");
    } catch (err) {
      if (err instanceof AnalyzeClientError) {
        setError({ message: err.message, retryInSeconds: err.retryAfterSeconds });
      } else {
        setError({
          message:
            "Something went wrong while analysing. Your text is still here — please try again.",
          retryInSeconds: null,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (id: string, patch: Partial<DecisionItem>) => {
    setAnalysis((prev) =>
      prev
        ? { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }
        : prev
    );
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-cream-line bg-cream-card">
        <div className="mx-auto flex max-w-6xl items-baseline justify-between px-4 py-5 sm:px-6">
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
              BriefReady
            </h1>
            <p className="mt-1 font-serif text-sm italic text-navy-muted sm:text-base">
              Clearer projects. Better conversations.
            </p>
          </div>
          <p className="hidden max-w-xs text-right text-xs leading-relaxed text-navy-faint sm:block">
            Turn an informal client request into a reviewed brief, checklist and follow-up
            questions.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {stage === "input" && (
          <InputScreen
            requestText={requestText}
            setRequestText={setRequestText}
            loading={loading}
            error={error}
            minChars={MIN_CHARS}
            maxChars={MAX_CHARS}
            onAnalyse={() => runAnalysis(requestText.trim())}
          />
        )}
        {stage === "review" && analysis && (
          <ReviewScreen
            requestText={requestText}
            analysis={analysis}
            onUpdateItem={updateItem}
            onContinue={() => setStage("outputs")}
            onEditRequest={() => setStage("input")}
          />
        )}
        {stage === "outputs" && analysis && (
          <OutputsTabs analysis={analysis} onBack={() => setStage("review")} />
        )}
        <QuoteCheckDemo />
      </main>

      <footer className="border-t border-cream-line py-6 text-center text-xs text-navy-faint">
        Your text is sent to an external AI and is not saved. Do not paste passwords or private
        records.
      </footer>
    </div>
  );
}
