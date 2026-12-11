'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { MentionsInput, Mention } from 'react-mentions';
import { mentionsStyles } from '@/app/nova-dash/card-dialog/constants';
import { renderMentionSuggestion } from '@/app/nova-dash/workspace/chat/mention-suggestion';
import { jsonFetcher } from '@/app/_shared/utils/fetch-json';

type MentionableUser = { id: string; display: string };

const EVERYONE: MentionableUser = { id: 'everyone', display: 'everyone' };

interface TeamMentionInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /**
   * Sugere também @everyone. Só onde o servidor expande esse id (nota interna
   * do WhatsApp): em comentário ele quebra a FK da notificação.
   */
  allowEveryone?: boolean;
  /** Lista sempre acima do cursor (campo no rodapé da tela). */
  forceAbove?: boolean;
}

/**
 * Campo de texto com @menção à equipe inteira (ADMIN, ADMIN+ e ADMIN++), lida
 * do banco por /api/admins: quem entra na equipe aparece sem deploy. Use este
 * em todo campo novo que marque pessoas.
 */
export function TeamMentionInput({
  value, onChange, placeholder, onKeyDown, allowEveryone, forceAbove,
}: TeamMentionInputProps) {
  const { data: team } = useSWR<MentionableUser[]>('/api/admins', jsonFetcher);
  const options = useMemo(() => {
    const people = (team ?? []).map((u) => ({ id: u.id, display: u.display }));
    return allowEveryone ? [EVERYONE, ...people] : people;
  }, [team, allowEveryone]);

  return (
    <MentionsInput
      value={value}
      onChange={(e: { target: { value: string } }) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      style={mentionsStyles}
      allowSuggestionsAboveCursor={!forceAbove}
      forceSuggestionsAboveCursor={forceAbove}
    >
      <Mention
        trigger="@"
        data={options}
        markup="@[__display__](__id__)"
        displayTransform={(_id: string, display: string) => `@${display}`}
        renderSuggestion={renderMentionSuggestion}
        appendSpaceOnAdd
      />
    </MentionsInput>
  );
}
