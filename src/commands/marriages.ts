import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChatInputCommandInteraction,
  ComponentType,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';
import { GuildConfig, SlashCommand } from '../types';
import { getGuildMarriages, MarriageRecord } from '../marriageStore';

const PAGE_SIZE = 15;
const COLLECTOR_TIMEOUT_MS = 2 * 60 * 1000;

function buildPageEmbed(marriages: MarriageRecord[], page: number, totalPages: number): EmbedBuilder {
  const start = page * PAGE_SIZE;
  const slice = marriages.slice(start, start + PAGE_SIZE);
  const lines = slice.map((m, idx) => {
    const unixSeconds = Math.floor(m.marriedAt / 1000);
    return `${start + idx + 1}. <@${m.userA}> ❤️ <@${m.userB}> — <t:${unixSeconds}:D>`;
  });

  return new EmbedBuilder()
    .setColor(0xff7fa5)
    .setTitle('💍 Браки на сервере')
    .setDescription(lines.join('\n'))
    .setFooter({ text: `Страница ${page + 1} из ${totalPages} • Всего браков: ${marriages.length}` });
}

function buildButtons(page: number, totalPages: number, disabled = false): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('marriages_prev')
      .setLabel('◀️ Назад')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || page <= 0),
    new ButtonBuilder()
      .setCustomId('marriages_next')
      .setLabel('Вперёд ▶️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled || page >= totalPages - 1),
  );
}

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('браки')
    .setDescription('Показать таблицу всех браков на сервере.') as unknown as SlashCommand['data'],

  access: 'public',

  async execute(interaction: ChatInputCommandInteraction, _gc: GuildConfig): Promise<void> {
    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Эта команда доступна только на сервере.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const marriages = await getGuildMarriages(interaction.guildId);
    if (marriages.length === 0) {
      await interaction.reply({
        content: 'На этом сервере пока нет ни одного брака.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const totalPages = Math.ceil(marriages.length / PAGE_SIZE);
    let page = 0;

    if (totalPages === 1) {
      await interaction.reply({ embeds: [buildPageEmbed(marriages, page, totalPages)] });
      return;
    }

    const reply = await interaction.reply({
      embeds: [buildPageEmbed(marriages, page, totalPages)],
      components: [buildButtons(page, totalPages)],
      withResponse: true,
    });

    const message = reply.resource?.message;
    if (!message) return;

    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: COLLECTOR_TIMEOUT_MS,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== interaction.user.id) {
        await i.reply({
          content: 'Листать страницы может только тот, кто вызвал команду.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (i.customId === 'marriages_prev' && page > 0) page -= 1;
      else if (i.customId === 'marriages_next' && page < totalPages - 1) page += 1;

      await i.update({
        embeds: [buildPageEmbed(marriages, page, totalPages)],
        components: [buildButtons(page, totalPages)],
      });
    });

    collector.on('end', async () => {
      await message.edit({ components: [buildButtons(page, totalPages, true)] }).catch(() => null);
    });
  },
};

export default command;
