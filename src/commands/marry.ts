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
import { createMarriage, getMarriage } from '../marriageStore';

const PROPOSAL_TIMEOUT_MS = 120_000;

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('венчаться')
    .setDescription('Сделать предложение руки и сердца выбранному пользователю.')
    .addUserOption((opt) =>
      opt
        .setName('пользователь')
        .setDescription('Пользователь, которому вы делаете предложение')
        .setRequired(true),
    ) as unknown as SlashCommand['data'],

  access: 'public',

  async execute(interaction: ChatInputCommandInteraction, _gc: GuildConfig): Promise<void> {
    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Эта команда доступна только на сервере.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const target = interaction.options.getUser('пользователь', true);
    const initiator = interaction.user;

    if (target.id === initiator.id) {
      await interaction.reply({
        content: 'Нельзя обвенчаться с самим собой.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (target.bot) {
      await interaction.reply({
        content: 'Нельзя обвенчаться с ботом.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (await getMarriage(interaction.guildId, initiator.id)) {
      await interaction.reply({
        content: 'Вы уже состоите в браке на этом сервере.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (await getMarriage(interaction.guildId, target.id)) {
      await interaction.reply({
        content: `<@${target.id}> уже состоит в браке на этом сервере.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('marry_accept')
        .setLabel('Согласиться')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('marry_decline')
        .setLabel('Отказаться')
        .setStyle(ButtonStyle.Danger),
    );

    const embed = new EmbedBuilder()
      .setColor(0xff7fa5)
      .setTitle('💍 Предложение руки и сердца')
      .setDescription(`<@${initiator.id}> предлагает <@${target.id}> вступить в брак!`);

    const response = await interaction.reply({
      content: `<@${target.id}>`,
      embeds: [embed],
      components: [row],
    });

    const message = await response.fetch();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: PROPOSAL_TIMEOUT_MS,
    });

    let resolved = false;

    collector.on('collect', async (btn) => {
      const isTarget = btn.user.id === target.id;
      const isInitiator = btn.user.id === initiator.id;

      if (btn.customId === 'marry_decline' && (isTarget || isInitiator)) {
        resolved = true;
        collector.stop('resolved');
        const declined = new EmbedBuilder()
          .setColor(0x888888)
          .setTitle(isInitiator ? '🚫 Предложение отменено' : '💔 Предложение отклонено')
          .setDescription(
            isInitiator
              ? `<@${initiator.id}> отменил(а) предложение для <@${target.id}>.`
              : `<@${target.id}> отклонил(а) предложение <@${initiator.id}>.`,
          );
        await btn.update({ content: '', embeds: [declined], components: [] });
        return;
      }

      if (!isTarget) {
        await btn.reply({
          content: 'Ответить на это предложение может только выбранный пользователь.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      resolved = true;
      collector.stop('resolved');

      if (
        (await getMarriage(interaction.guildId!, initiator.id)) ||
        (await getMarriage(interaction.guildId!, target.id))
      ) {
        const conflict = new EmbedBuilder()
          .setColor(0x888888)
          .setTitle('❌ Не удалось заключить брак')
          .setDescription('Один из участников уже успел вступить в другой брак.');
        await btn.update({ content: '', embeds: [conflict], components: [] });
        return;
      }

      await createMarriage(interaction.guildId!, initiator.id, target.id);
      const accepted = new EmbedBuilder()
        .setColor(0xff7fa5)
        .setTitle('💖 Брак заключён!')
        .setDescription(`<@${initiator.id}> и <@${target.id}> теперь в браке!`);
      await btn.update({ content: '', embeds: [accepted], components: [] });
    });

    collector.on('end', async (_collected, reason) => {
      if (resolved || reason !== 'time') return;
      const expired = new EmbedBuilder()
        .setColor(0x888888)
        .setTitle('⌛ Время вышло')
        .setDescription(`<@${target.id}> не успел(а) ответить на предложение <@${initiator.id}>.`);
      await interaction.editReply({ content: '', embeds: [expired], components: [] }).catch(() => {});
    });
  },
};

export default command;
