import { useState } from "react";
import { AuthProvider, useAuth } from "./auth";
import { AuthScreen } from "./AuthScreen";
import { MatchListScreen } from "./MatchListScreen";
import { LiveMatchScreen } from "./LiveMatchScreen";

function Shell() {
  const { user } = useAuth();
  const [matchId, setMatchId] = useState<string | null>(null);

  if (!user) return <AuthScreen />;
  if (matchId) return <LiveMatchScreen matchId={matchId} onBack={() => setMatchId(null)} />;
  return <MatchListScreen onSelect={setMatchId} />;
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
