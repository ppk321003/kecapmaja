import { AlertCircle, Bell, CheckCircle2, Clock3, ExternalLink, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNotificationsContext } from "@/contexts/NotificationsContext";

function getTaskIcon(priority: string) {
  if (priority === "high") return <AlertCircle className="h-4 w-4 text-destructive" />;
  if (priority === "medium") return <Clock3 className="h-4 w-4 text-amber-600" />;
  return <CheckCircle2 className="h-4 w-4 text-primary" />;
}

export default function TugasSaya() {
  const { notifications, unreadCount, dismissNotification, clearAll } = useNotificationsContext();

  return (
    <Layout>
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="relative rounded-xl bg-primary/10 p-3 text-primary">
            <Bell className="h-6 w-6" />
            {unreadCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold">Tugas Saya</h1>
            <p className="text-sm text-muted-foreground">
              {unreadCount} pemberitahuan dan tindak lanjut untuk akun Anda.
            </p>
          </div>
        </div>

        {notifications.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <Bell className="h-8 w-8 text-muted-foreground/50" />
              <p className="font-medium">Belum ada tugas atau pemberitahuan.</p>
              <p className="text-sm text-muted-foreground">Informasi tindak lanjut akan muncul di sini.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={clearAll}>
                <Trash2 className="mr-2 h-4 w-4" />
                Hapus Semua
              </Button>
            </div>
            {notifications.map((notification) => (
              <Card key={notification.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-1">{getTaskIcon(notification.priority)}</span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <CardTitle className="text-base">{notification.title}</CardTitle>
                      <p className="text-sm text-muted-foreground">{notification.message}</p>
                    </div>
                    <Badge variant={notification.priority === "high" ? "destructive" : "secondary"}>
                      {notification.priority === "high" ? "Prioritas tinggi" : notification.priority === "medium" ? "Perlu perhatian" : "Info"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3 pt-0">
                  <span className="text-xs text-muted-foreground">
                    {notification.displayTime || notification.createdAt.toLocaleString("id-ID")}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => dismissNotification(notification.id)}
                    >
                      Hapus
                    </Button>
                    {notification.actionUrl && (
                      <Button asChild size="sm" variant="outline">
                        <Link to={notification.actionUrl}>
                          Buka
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
