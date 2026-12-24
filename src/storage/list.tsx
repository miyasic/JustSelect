import { Action, ActionPanel, Alert, confirmAlert, Icon, showToast, Toast } from "@raycast/api";
import { useEffect, useState } from "react";
import type { Collection } from "./collection";

export function useRecords<T>(collection: Collection<T>, onLoad?: (rows: T[]) => void) {
  const [records, setRecords] = useState<T[]>();
  useEffect(() => {
    let loading = true;
    const unsubscribe = collection.subscribe((rows) => {
      loading = false;
      setRecords(rows);
    });
    collection.read().then(
      (rows) => {
        if (loading) {
          setRecords(rows);
          onLoad?.(rows);
        }
      },
      () => {
        if (loading) {
          setRecords([]);
          void showToast({ style: Toast.Style.Failure, title: "Could not read saved data" });
        }
      },
    );
    return () => {
      loading = false;
      unsubscribe();
    };
  }, [collection, onLoad]);
  return { records: records ?? [], isLoading: records === undefined };
}

interface DeleteProps<T> {
  collection: Collection<T>;
  matches: (row: T) => boolean;
  title: string;
  allTitle: string;
  message?: string;
}

export function DeleteActions<T>({ collection, matches, title, allTitle, message }: DeleteProps<T>) {
  async function remove(all: boolean) {
    if (all || message) {
      const confirmed = await confirmAlert({
        icon: Icon.Trash,
        title: (all ? allTitle : title) + "?",
        message: all
          ? "This deletes all saved entries in this list, including hidden ones. This cannot be undone."
          : message,
        primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
      });
      if (!confirmed) return;
    }
    try {
      await collection.update((rows) => (all ? [] : rows.filter((row) => !matches(row))));
    } catch {
      await showToast({ style: Toast.Style.Failure, title: "Could not delete saved data" });
    }
  }

  return (
    <ActionPanel.Section>
      <Action
        title={title}
        icon={Icon.Trash}
        style={Action.Style.Destructive}
        shortcut={{ modifiers: ["ctrl"], key: "x" }}
        onAction={() => remove(false)}
      />
      <Action
        title={allTitle}
        icon={Icon.Trash}
        style={Action.Style.Destructive}
        shortcut={{ modifiers: ["ctrl", "shift"], key: "x" }}
        onAction={() => remove(true)}
      />
    </ActionPanel.Section>
  );
}
