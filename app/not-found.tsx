import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { House, SearchX } from "lucide-react";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <div className="grid gap-6">
      <div className="mx-auto grid w-full max-w-md gap-6 py-12">
        <Card className="rounded-2xl">
          <CardContent className="grid gap-4 p-8 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
              <SearchX className="size-6" />
            </div>
            <div className="grid gap-1">
              <h1 className="font-heading text-2xl font-medium tracking-tight">
                Page not found
              </h1>
              <p className="text-sm text-muted-foreground">
                The page you&apos;re looking for doesn&apos;t exist or has
                been moved.
              </p>
            </div>
            <Button
              variant="outline"
              size="lg"
              className="mx-auto"
              nativeButton={false}
              render={<Link href="/" />}
            >
              <House />
              Back to dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
