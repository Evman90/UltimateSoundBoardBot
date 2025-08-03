import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Download, Upload, FileJson, Save, Trash2, Shield, Settings } from 'lucide-react';
import { browserStorage } from '@/lib/browser-storage';
import { useQueryClient } from '@tanstack/react-query';
import { ADMIN_DEFAULT_LOADED_KEY } from '@/data/admin-default-profile';

export function ProfileManagerBrowser() {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [hasDefaultProfile, setHasDefaultProfile] = useState(false);
  const [hasAdminDefaultLoaded, setHasAdminDefaultLoaded] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Check if default profile exists on component mount
  useEffect(() => {
    const checkDefaultProfile = () => {
      const defaultProfileData = localStorage.getItem('callsound-default-profile');
      setHasDefaultProfile(!!defaultProfileData);
      
      const adminDefaultLoaded = localStorage.getItem(ADMIN_DEFAULT_LOADED_KEY);
      setHasAdminDefaultLoaded(!!adminDefaultLoaded);
    };
    
    checkDefaultProfile();
  }, []);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const profileData = await browserStorage.exportProfile();
      
      const blob = new Blob([JSON.stringify(profileData, null, 2)], {
        type: 'application/json',
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `callsound-profile-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast({
        title: "Profile exported",
        description: "Your profile has been downloaded successfully.",
      });
    } catch (error) {
      console.error('Export error:', error);
      toast({
        title: "Export failed",
        description: "Failed to export profile",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleImport = async () => {
    if (!importFile) return;
    
    setIsImporting(true);
    try {
      const text = await importFile.text();
      const profileData = JSON.parse(text);
      
      await browserStorage.importProfile(profileData);
      
      // Invalidate all queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ['/api/sound-clips'] });
      queryClient.invalidateQueries({ queryKey: ['/api/trigger-words'] });
      queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
      
      setImportFile(null);
      toast({
        title: "Profile imported",
        description: "Your profile has been loaded successfully.",
      });
    } catch (error) {
      console.error('Import error:', error);
      toast({
        title: "Import failed",
        description: "Failed to import profile. Please check the file format.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleSaveAsDefault = async () => {
    try {
      const profileData = await browserStorage.exportProfile();
      localStorage.setItem('callsound-default-profile', JSON.stringify(profileData));
      setHasDefaultProfile(true);
      
      toast({
        title: "Default profile saved",
        description: "Current profile will now auto-load when the app starts.",
      });
    } catch (error) {
      console.error('Save default profile error:', error);
      toast({
        title: "Save failed",
        description: "Failed to save current profile as default",
        variant: "destructive",
      });
    }
  };

  const handleRemoveDefault = async () => {
    try {
      localStorage.removeItem('callsound-default-profile');
      setHasDefaultProfile(false);
      
      toast({
        title: "Default profile removed",
        description: "Auto-load has been disabled.",
      });
    } catch (error) {
      console.error('Remove default profile error:', error);
      toast({
        title: "Remove failed",
        description: "Failed to remove default profile",
        variant: "destructive",
      });
    }
  };

  const handleSetCurrentAsAdminDefault = async () => {
    try {
      // Export current profile data
      const profileData = await browserStorage.exportProfile();
      
      // Show the user the JSON to copy to admin-default-profile.ts
      const jsonString = JSON.stringify(profileData, null, 2);
      
      // Create a text area with the JSON content for easy copying
      const textArea = document.createElement('textarea');
      textArea.value = `// Current profile exported for admin default:\nexport const ADMIN_DEFAULT_PROFILE = ${jsonString};\n\n// Copy this content to replace the ADMIN_DEFAULT_PROFILE in client/src/data/admin-default-profile.ts`;
      textArea.style.width = '80%';
      textArea.style.height = '400px';
      textArea.style.position = 'fixed';
      textArea.style.top = '10%';
      textArea.style.left = '10%';
      textArea.style.zIndex = '9999';
      textArea.style.background = 'white';
      textArea.style.border = '2px solid #333';
      textArea.style.padding = '10px';
      document.body.appendChild(textArea);
      textArea.select();
      
      // Auto-remove after 30 seconds
      setTimeout(() => {
        if (document.body.contains(textArea)) {
          document.body.removeChild(textArea);
        }
      }, 30000);
      
      toast({
        title: "Profile data ready",
        description: "Current profile JSON is displayed. Copy it to set as admin default.",
      });
    } catch (error) {
      console.error('Export current profile error:', error);
      toast({
        title: "Export failed",
        description: "Failed to export current profile data",
        variant: "destructive",
      });
    }
  };

  const handleResetAdminDefault = async () => {
    try {
      // Clear the admin default loaded flag
      localStorage.removeItem(ADMIN_DEFAULT_LOADED_KEY);
      setHasAdminDefaultLoaded(false);
      
      toast({
        title: "Admin default reset",
        description: "Administrator default profile will load on next app start.",
      });
    } catch (error) {
      console.error('Reset admin default error:', error);
      toast({
        title: "Reset failed",
        description: "Failed to reset administrator default",
        variant: "destructive",
      });
    }
  };

  const handleClearData = async () => {
    try {
      await browserStorage.clearAllData();
      
      // Invalidate all queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ['/api/sound-clips'] });
      queryClient.invalidateQueries({ queryKey: ['/api/trigger-words'] });
      queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
      
      toast({
        title: "Data cleared",
        description: "All sound clips and settings have been cleared.",
      });
    } catch (error) {
      console.error('Clear data error:', error);
      toast({
        title: "Clear failed",
        description: "Failed to clear data",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5" />
            Profile Management
          </CardTitle>
          <CardDescription>
            Export your current soundboard or import a previously saved profile.
            All data is stored locally in your browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Export Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Export Profile</Label>
            <p className="text-sm text-muted-foreground">
              Download all your sound clips, trigger words, and settings as a JSON file.
            </p>
            <Button 
              onClick={handleExport} 
              disabled={isExporting}
              className="w-full"
            >
              <Download className="mr-2 h-4 w-4" />
              {isExporting ? "Exporting..." : "Export Profile"}
            </Button>
          </div>

          <Separator />

          {/* Import Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Import Profile</Label>
            <p className="text-sm text-muted-foreground">
              Upload a previously exported profile file to restore your soundboard.
            </p>
            <Input
              type="file"
              accept=".json"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full"
            />
            <Button 
              onClick={handleImport} 
              disabled={!importFile || isImporting}
              variant="outline"
              className="w-full"
            >
              <Upload className="mr-2 h-4 w-4" />
              {isImporting ? "Importing..." : "Import Profile"}
            </Button>
          </div>

          <Separator />

          {/* Auto-Load Profile Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Auto-Load Profile</Label>
            <p className="text-sm text-muted-foreground">
              {hasDefaultProfile 
                ? "A default profile is set to auto-load when the app starts." 
                : "Save the current profile to auto-load when the app starts."}
            </p>
            <div className="flex gap-2">
              {!hasDefaultProfile ? (
                <Button 
                  onClick={handleSaveAsDefault}
                  variant="outline"
                  className="flex-1"
                >
                  <Save className="mr-2 h-4 w-4" />
                  Set as Default
                </Button>
              ) : (
                <Button 
                  onClick={handleRemoveDefault}
                  variant="outline"
                  className="flex-1"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remove Auto-Load
                </Button>
              )}
            </div>
          </div>

          <Separator />

          {/* Administrator Controls Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Administrator Controls
            </Label>
            <p className="text-sm text-muted-foreground">
              {hasAdminDefaultLoaded 
                ? "The administrator default profile has been loaded for this browser."
                : "The administrator default profile will load automatically on next visit."}
            </p>
            <div className="flex flex-col gap-2">
              <Button 
                onClick={handleSetCurrentAsAdminDefault}
                variant="outline"
                className="w-full"
              >
                <Save className="mr-2 h-4 w-4" />
                Set Current as Admin Default
              </Button>
              <Button 
                onClick={handleResetAdminDefault}
                variant="outline"
                className="w-full"
                disabled={!hasAdminDefaultLoaded}
              >
                <Settings className="mr-2 h-4 w-4" />
                Reset Admin Default
              </Button>
            </div>
          </div>

          <Separator />

          {/* Clear Data Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-destructive">Clear All Data</Label>
            <p className="text-sm text-muted-foreground">
              Remove all sound clips, trigger words, and settings. This action cannot be undone.
            </p>
            <Button 
              onClick={handleClearData}
              variant="destructive"
              className="w-full"
            >
              Clear All Data
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}