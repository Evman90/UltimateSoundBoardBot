import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { ChevronDown, ChevronRight, Cloud, CloudDownload, Lock, Trash2, Save } from "lucide-react";
import type { ServerProfile } from "@shared/schema";

export function ServerProfileManager() {
  const [filename, setFilename] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [profileToDelete, setProfileToDelete] = useState<string>("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Get server profiles
  const { data: profilesData, isLoading: profilesLoading } = useQuery({
    queryKey: ["/api/profile/server-profiles"],
    queryFn: async () => {
      const response = await apiRequest("/api/profile/server-profiles");
      return response.profiles as ServerProfile[];
    },
  });

  const profiles = profilesData || [];

  // Save profile to server mutation
  const saveToServerMutation = useMutation({
    mutationFn: async ({ filename, readOnly }: { filename: string; readOnly: boolean }) => {
      return apiRequest("/api/profile/save-to-server", {
        method: "POST",
        body: JSON.stringify({ filename, readOnly }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/profile/server-profiles"] });
      setFilename("");
      setReadOnly(false);
      setShowSaveDialog(false);
      toast({
        title: "Success",
        description: "Profile saved to server successfully!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save profile to server",
        variant: "destructive",
      });
    },
  });

  // Load profile from server mutation
  const loadFromServerMutation = useMutation({
    mutationFn: async (filename: string) => {
      return apiRequest(`/api/profile/load-from-server/${filename}`, {
        method: "GET",
      });
    },
    onSuccess: () => {
      // Invalidate all queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ["/api/sound-clips"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trigger-words"] });
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
      toast({
        title: "Success",
        description: "Profile loaded from server successfully!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to load profile from server",
        variant: "destructive",
      });
    },
  });

  // Delete profile from server mutation
  const deleteFromServerMutation = useMutation({
    mutationFn: async (filename: string) => {
      return apiRequest(`/api/profile/server-profiles/${filename}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/profile/server-profiles"] });
      setShowDeleteDialog(false);
      setProfileToDelete("");
      toast({
        title: "Success",
        description: "Profile deleted from server successfully!",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete profile from server",
        variant: "destructive",
      });
    },
  });

  const handleSaveToServer = () => {
    if (!filename.trim()) {
      toast({
        title: "Error",
        description: "Please enter a filename",
        variant: "destructive",
      });
      return;
    }
    saveToServerMutation.mutate({ filename: filename.trim(), readOnly });
  };

  const handleLoadFromServer = (profileName: string) => {
    loadFromServerMutation.mutate(profileName);
  };

  const handleDeleteFromServer = () => {
    if (profileToDelete) {
      deleteFromServerMutation.mutate(profileToDelete);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString() + ' ' + new Date(dateString).toLocaleTimeString();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Cloud className="h-5 w-5" />
          <span>Cloud Profile Storage</span>
        </CardTitle>
        <CardDescription>
          Save and load your soundboard profiles to/from the cloud database
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Save to Server Button */}
        <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
          <DialogTrigger asChild>
            <Button className="w-full" variant="default">
              <Save className="h-4 w-4 mr-2" />
              Save to Server
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save Profile to Server</DialogTitle>
              <DialogDescription>
                Save your current soundboard profile to the cloud database
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="filename">Profile Name</Label>
                <Input
                  id="filename"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder="Enter profile name..."
                  className="mt-1"
                />
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="readOnly"
                  checked={readOnly}
                  onCheckedChange={(checked) => setReadOnly(!!checked)}
                />
                <Label htmlFor="readOnly" className="flex items-center space-x-2">
                  <Lock className="h-4 w-4" />
                  <span>Make read-only (prevents editing/deletion)</span>
                </Label>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowSaveDialog(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveToServer}
                disabled={saveToServerMutation.isPending || !filename.trim()}
              >
                {saveToServerMutation.isPending ? "Saving..." : "Save Profile"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Server Profiles List */}
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              <div className="flex items-center space-x-2">
                <CloudDownload className="h-4 w-4" />
                <span>Load from Server ({profiles.length} profiles)</span>
              </div>
              {isOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 mt-2">
            {profilesLoading ? (
              <div className="text-center py-4 text-gray-500">Loading profiles...</div>
            ) : profiles.length === 0 ? (
              <div className="text-center py-4 text-gray-500">No server profiles found</div>
            ) : (
              profiles.map((profile) => (
                <div
                  key={profile.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <div className="flex-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-medium">{profile.name}</span>
                      {profile.readOnly && (
                        <Badge variant="secondary" className="flex items-center space-x-1">
                          <Lock className="h-3 w-3" />
                          <span>Read-only</span>
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm text-gray-500 mt-1">
                      <span>{formatFileSize(profile.size)}</span>
                      {profile.updatedAt && (
                        <span> • Updated {formatDate(profile.updatedAt.toString())}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button
                      size="sm"
                      onClick={() => handleLoadFromServer(profile.name)}
                      disabled={loadFromServerMutation.isPending}
                    >
                      {loadFromServerMutation.isPending ? "Loading..." : "Load"}
                    </Button>
                    {!profile.readOnly && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setProfileToDelete(profile.name);
                          setShowDeleteDialog(true);
                        }}
                        disabled={deleteFromServerMutation.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CollapsibleContent>
        </Collapsible>

        {/* Delete Confirmation Dialog */}
        <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Profile</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete the profile "{profileToDelete}"? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowDeleteDialog(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeleteFromServer}
                disabled={deleteFromServerMutation.isPending}
              >
                {deleteFromServerMutation.isPending ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}