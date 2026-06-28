import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ScanProvider } from "@/contexts/ScanContext";

import Dashboard from "@/pages/Dashboard";
import Scanner from "@/pages/Scanner";
import Editor from "@/pages/Editor";
import ScanDetail from "@/pages/ScanDetail";
import Folders from "@/pages/Folders";
import Search from "@/pages/Search";
import Settings from "@/pages/Settings";
import Onboarding from "@/pages/Onboarding";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/scan" component={Scanner} />
      <Route path="/edit/:id" component={Editor} />
      <Route path="/scan/:id" component={ScanDetail} />
      <Route path="/folders" component={Folders} />
      <Route path="/search" component={Search} />
      <Route path="/settings" component={Settings} />
      <Route path="/onboarding" component={Onboarding} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark">
        <ScanProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </ScanProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
