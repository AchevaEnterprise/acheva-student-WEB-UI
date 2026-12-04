import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';

import { ToastService } from '../../core/utility/toast.service';
import { ViewportService } from '../../core/services/viewport';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { ChatThread } from './components/chat-thread/chat-thread';
import {
  IConversationSummary,
  IDirectoryPerson,
  IMessage,
  IStreamEvent,
} from './models/messaging.model';
import { MessagingService } from './services/messaging.service';
import {
  appendMessage,
  lastMessageFrom,
  mergeInbox,
  mergeThread,
  messageFrom,
  settleLastMessage,
  settleMessage,
  withLastMessage,
} from './utils/inbox-sync';
import { listTimestamp } from './utils/message-day';
import { readablePreview } from './utils/readable-text';
import { sendFailureText } from './utils/send-failure';

/**
 * Messages, as a student sees them.
 *
 * The same two-pane chat as the staff portal, with the parts a student has no
 * use for taken out rather than hidden. There is no people picker, because a
 * student can write to exactly one person — their Course Advisor — so the
 * button opens that thread directly instead of asking them to find someone in
 * a list of one. There is no announcement composer, because students do not
 * address rooms; they receive notices from their Head, Dean and advisor, and
 * those threads are read-only by design.
 *
 * Support is deliberately NOT here. Writing to Acheva is a different
 * relationship from writing to your department, and it has its own page.
 */
@Component({
  selector: 'app-messages',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, Skeleton, ChatThread],
  templateUrl: './messages.html',
  styleUrl: './messages.scss',
})
export class Messages implements OnInit {
  private readonly messaging = inject(MessagingService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewport = inject(ViewportService);
  readonly isMobile = this.viewport.isMobile;

  readonly conversations = signal<IConversationSummary[]>([]);
  readonly messages = signal<IMessage[]>([]);
  readonly active = signal<IConversationSummary | null>(null);
  readonly loadingInbox = signal(true);
  readonly loadingThread = signal(false);
  readonly search = signal('');
  /** True while the "message my advisor" button is resolving who that is. */
  readonly opening = signal(false);

  /** Support has its own page; it must not appear in this list. */
  readonly visible = computed(() => this.conversations().filter((c) => c.kind !== 'SUPPORT'));

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.visible();
    return this.visible().filter((c) => (c.title ?? '').toLowerCase().includes(term));
  });

  readonly totalUnread = computed(() => this.visible().reduce((sum, c) => sum + c.unread, 0));

  ngOnInit(): void {
    this.loadInbox();

    this.messaging.start();
    this.messaging.stream$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => this.onStreamEvent(event));

    // The stream was down, or the tab was away: refetch both panes.
    this.messaging.resync$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.resync());

    this.destroyRef.onDestroy(() => this.messaging.setActiveConversation(null));
  }

  /**
   * Only the newest inbox request may write the list. Two can be in flight
   * (a new conversation and a resync, say), and the older answering last
   * would put back what the newer had already replaced.
   */
  private inboxRequest = 0;

  /** `then` runs with the fresh rows — `openWith` uses it to open the new thread. */
  private loadInbox(then?: (rows: IConversationSummary[]) => void, failed?: () => void): void {
    const request = ++this.inboxRequest;
    this.messaging
      .inbox()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          if (request !== this.inboxRequest) return;
          this.conversations.set(
            mergeInbox(this.conversations(), resp.data.conversations, this.active()?.id ?? null)
          );
          this.loadingInbox.set(false);
          then?.(this.conversations());
        },
        error: () => {
          this.loadingInbox.set(false);
          failed?.();
        },
      });
  }

  constructor() {
    // Phone: an open conversation takes the whole screen, composer at the
    // foot, so the tab bar steps aside — and comes back when it closes.
    effect(() => this.viewport.hideTabs.set(this.isMobile() && !!this.active()));
    this.destroyRef.onDestroy(() => this.viewport.hideTabs.set(false));
  }

  /** Phone: back from a conversation to the list. */
  closeThread(): void {
    this.active.set(null);
    this.messaging.setActiveConversation(null);
  }

  open(conversation: IConversationSummary): void {
    this.active.set(conversation);
    this.messaging.setActiveConversation(conversation.id);
    this.loadingThread.set(true);
    this.messages.set([]);
    this.loadThread(conversation.id);
    // The pill goes now; the server is told once, when the thread has loaded.
    this.zeroUnread(conversation.id);
  }

  /**
   * Fetch the open thread. The first load fills it; a resync lays the fresh
   * page over what is on screen without a skeleton, keeping what is still
   * sending. A reply for a thread no longer open is dropped, or it would fill
   * the new thread with the old one's messages.
   */
  private loadThread(conversationId: string): void {
    this.messaging
      .thread(conversationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          if (this.active()?.id !== conversationId) return;
          // Newest first on the wire for cursor paging; oldest at the top for
          // a reader, as every chat does it.
          const fresh = [...resp.data.messages].reverse();
          this.messages.update((rows) => mergeThread(rows, fresh));
          this.loadingThread.set(false);
          // Something arrived while the stream was down, and they are looking
          // at it: it is read.
          if (resp.data.conversation.unread > 0) this.clearUnread(conversationId);
        },
        error: () => {
          if (this.active()?.id === conversationId) this.loadingThread.set(false);
        },
      });
  }

  /** Refetch both panes — see `MessagingService.resync$`. */
  private resync(): void {
    this.loadInbox();
    const open = this.active();
    if (open) this.loadThread(open.id);
  }

  private zeroUnread(conversationId: string): void {
    this.conversations.update((rows) =>
      rows.map((row) => (row.id === conversationId && row.unread > 0 ? { ...row, unread: 0 } : row))
    );
  }

  private clearUnread(conversationId: string): void {
    this.zeroUnread(conversationId);
    this.messaging
      .markRead(conversationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  /**
   * Open the thread with my Course Advisor.
   *
   * The directory is asked who that is rather than the student being shown a
   * picker: for a student it returns exactly their advisor and nobody else, so
   * a list would be a list of one. When no advisor is assigned to their level
   * the server says so in words, and that is what gets shown — an empty picker
   * would read as a broken screen.
   */
  messageAdvisor(): void {
    const existing = this.visible().find((c) => c.kind === 'ADVISORY');
    if (existing) {
      this.open(existing);
      return;
    }

    this.opening.set(true);
    this.messaging
      .directory('STAFF')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          const advisor = resp.data.groups[0]?.people[0];
          if (!advisor) {
            this.opening.set(false);
            this.toast.showNotification(
              'warning',
              'No Course Advisor yet',
              resp.data.unavailableReason ??
                'No Course Advisor has been assigned to your level yet.'
            );
            return;
          }
          this.openWith(advisor);
        },
        error: () => {
          this.opening.set(false);
          this.toast.showNotification(
            'error',
            'Could not open that conversation',
            'Please try again in a moment.'
          );
        },
      });
  }

  private openWith(person: IDirectoryPerson): void {
    this.messaging
      .openWith(person.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          const id = String(resp.data?._id ?? '');
          if (!id) {
            this.opening.set(false);
            return;
          }
          // Refetch so the new thread arrives with a real title rather than
          // one synthesised here — two places that know the shape of an inbox
          // row is one too many.
          this.loadInbox(
            (rows) => {
              const found = rows.find((c) => c.id === id);
              if (found) this.open(found);
              this.opening.set(false);
            },
            () => this.opening.set(false)
          );
        },
        error: (err) => {
          this.opening.set(false);
          this.toast.showNotification(
            'error',
            'Could not open that conversation',
            err?.error?.message ?? 'Please try again.'
          );
        },
      });
  }

  /** Optimistic send — the bubble appears now and is reconciled after. */
  send(body: string): void {
    const conversation = this.active();
    if (!body || !conversation) return;

    const localId = `pending-${Date.now()}`;
    const at = new Date().toISOString();
    this.messages.update((rows) => [
      ...rows,
      {
        id: localId,
        body,
        kind: 'TEXT',
        sender: null,
        mine: true,
        createdAt: at,
        pending: true,
        read: false,
      },
    ]);
    // The row moves with the bubble, not a round trip later.
    this.conversations.update((rows) =>
      withLastMessage(
        rows,
        conversation.id,
        { preview: body, at, sender: null, mine: true, read: false, pending: true, localId },
        'keep'
      )
    );

    this.messaging
      .send(conversation.id, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          this.messages.update((rows) => settleMessage(rows, localId, resp.data));
          this.conversations.update((rows) =>
            settleLastMessage(rows, conversation.id, localId, resp.data)
          );
        },
        error: (err: unknown) => {
          // Kept and marked, never dropped: losing what somebody typed is
          // worse than showing them it did not send.
          this.messages.update((rows) =>
            rows.map((row) => (row.id === localId ? { ...row, pending: false, failed: true } : row))
          );
          this.conversations.update((rows) =>
            settleLastMessage(rows, conversation.id, localId, null)
          );
          this.toast.showNotification('error', 'Not sent', sendFailureText(err));
        },
      });
  }

  private onStreamEvent(event: IStreamEvent): void {
    if (event.type === 'conversation:new') {
      this.loadInbox();
      return;
    }

    if (event.type === 'message:read') {
      this.applyReadReceipt(event);
      return;
    }

    if (event.type !== 'message:new') return;

    const { conversationId } = event.payload;

    // A conversation this session has never seen: refetch rather than invent
    // a row, so it arrives with its real title.
    if (!this.conversations().some((c) => c.id === conversationId)) {
      this.loadInbox();
      return;
    }

    // The open thread gets the bubble AND its row moves with it — the row
    // used to be left behind, still saying "No messages yet" beside the
    // message. Any other thread moves up with one more unread.
    const isOpen = this.active()?.id === conversationId;
    this.conversations.update((rows) =>
      withLastMessage(rows, conversationId, lastMessageFrom(event), isOpen ? 'clear' : 'add')
    );

    if (isOpen) {
      this.messages.update((rows) => appendMessage(rows, messageFrom(event)));
      this.clearUnread(conversationId);
    }
  }

  /** They opened the thread: everything I sent up to that moment is read. */
  private applyReadReceipt(event: IStreamEvent): void {
    const { conversationId } = event.payload;
    const readAt = new Date(event.payload.at ?? Date.now()).getTime();

    if (this.active()?.id === conversationId) {
      this.messages.update((rows) =>
        rows.map((row) =>
          row.mine && !row.read && new Date(row.createdAt).getTime() <= readAt
            ? { ...row, read: true }
            : row
        )
      );
    }

    this.conversations.update((rows) =>
      rows.map((row) => {
        if (row.id !== conversationId || !row.lastMessage?.mine) return row;
        const at = row.lastMessage.at;
        if (at && new Date(at).getTime() > readAt) return row;
        return { ...row, lastMessage: { ...row.lastMessage, read: true } };
      })
    );
  }

  rowTickFor(conversation: IConversationSummary): 'none' | 'sent' | 'read' {
    const last = conversation.lastMessage;
    if (!last?.mine || conversation.kind === 'ANNOUNCEMENT') return 'none';
    if (last.pending || last.failed) return 'none';
    return last.read ? 'read' : 'sent';
  }

  initialsFor(conversation: IConversationSummary): string {
    if (conversation.kind === 'ANNOUNCEMENT') return '📣';
    return (conversation.title ?? '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  /** A preview safe to print — never raw ciphertext. See `readable-text.ts`. */
  previewOf(conversation: IConversationSummary): string {
    return readablePreview(conversation.lastMessage?.preview);
  }

  /** Time for today's threads, a day for anything older. WhatsApp's rule. */
  stampFor(conversation: IConversationSummary): string {
    return listTimestamp(conversation.lastMessage?.at);
  }

  trackById = (_: number, item: { id: string }) => item.id;
}
