import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "@/pages/home";
import { SettingsPage } from "@/pages/settings";
import NotFound from "@/pages/not-found";
import { useEffect } from "react";
import { browserStorage } from "@/lib/browser-storage";
import { ADMIN_DEFAULT_PROFILE, ENABLE_ADMIN_DEFAULT, ADMIN_DEFAULT_LOADED_KEY } from "@/data/admin-default-profile";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/settings" component={SettingsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    // Auto-load profile on startup (user default or admin default)
    const loadStartupProfile = async () => {
      try {
        // First check if there's a user-set default profile stored in localStorage
        const userDefaultProfileData = localStorage.getItem('callsound-default-profile');
        
        if (userDefaultProfileData) {
          console.log("Loading user default profile from localStorage...");
          const profileData = JSON.parse(userDefaultProfileData);
          await browserStorage.importProfile(profileData);
          console.log("User default profile loaded successfully");
          
          // Invalidate queries to refresh the UI
          queryClient.invalidateQueries();
          return;
        }
        
        // If no user default and admin default is enabled, check if we should load admin default
        if (ENABLE_ADMIN_DEFAULT) {
          const adminDefaultLoaded = localStorage.getItem(ADMIN_DEFAULT_LOADED_KEY);
          
          // Only load admin default once per browser (unless user clears data)
          if (!adminDefaultLoaded) {
            console.log("Loading administrator default profile...");
            await browserStorage.importProfile(ADMIN_DEFAULT_PROFILE);
            
            // Mark that admin default has been loaded
            localStorage.setItem(ADMIN_DEFAULT_LOADED_KEY, "true");
            
            console.log("Administrator default profile loaded successfully");
            
            // Invalidate queries to refresh the UI
            queryClient.invalidateQueries();
            return;
          }
        }
        
        console.log("No default profile found or already loaded");
      } catch (error) {
        console.error("Failed to load startup profile:", error);
      }
    };

    loadStartupProfile();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
