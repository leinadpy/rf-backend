import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(private configService: ConfigService) {}

  async sendMessage(phoneNumber: string, message: string): Promise<boolean> {
    try {
      const accessToken = this.configService.get<string>('WHATSAPP_TOKEN');
      const phoneNumberId = this.configService.get<string>(
        'WHATSAPP_PHONE_NUMBER_ID',
      );

      if (!accessToken || !phoneNumberId) {
        this.logger.warn('WhatsApp credentials not configured');
        return false;
      }

      // Format phone number (remove any non-numeric characters)
      const formattedPhone = phoneNumber.replace(/\D/g, '');

      const url = `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`;

      const body = {
        messaging_product: 'whatsapp',
        to: formattedPhone,
        type: 'text',
        text: {
          body: message,
        },
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        this.logger.log(
          `WhatsApp message sent successfully to ${formattedPhone}`,
        );
        return true;
      } else {
        const errorData = await response.text();
        this.logger.error(`Failed to send WhatsApp message: ${errorData}`);
        return false;
      }
    } catch (error: any) {
      this.logger.error(
        `Error sending WhatsApp message: ${(error as Error).message}`,
      );
      return false;
    }
  }

  async sendPhotoSelectionLink(
    phoneNumber: string,
    eventName: string,
    token: string,
  ): Promise<boolean> {
    const selectionUrl = `${this.configService.get('FRONTEND_URL') || 'http://localhost:3000'}/select-photos?token=${token}`;

    const message =
      `📸 *Selección de Fotos*\n\n` +
      `Hola! Las fotos del evento "${eventName}" ya están disponibles.\n\n` +
      `🔗 Ingresa al siguiente link para seleccionar tus fotos favoritas:\n` +
      `${selectionUrl}\n\n` +
      `⏰ *Importante:* Este link expira en 30 minutos.\n\n` +
      `¡Gracias por confiar en nosotros! 📸✨`;

    return this.sendMessage(phoneNumber, message);
  }

  async sendPhotosReadyNotification(
    phoneNumber: string,
    eventName: string,
  ): Promise<boolean> {
    const message =
      `📷 *Fotos Listas para Descargar*\n\n` +
      `¡Excelente noticia! Las fotos del evento "${eventName}" ya están listas para descargar.\n\n` +
      `🔗 Ingresa a tu cuenta en nuestra web para descargarlas.\n\n` +
      `¡Esperamos que disfrutes tus fotos! 📸✨`;

    return this.sendMessage(phoneNumber, message);
  }

  async sendPhysicalPhotosReadyNotification(
    phoneNumber: string,
    eventName: string,
  ): Promise<boolean> {
    const message =
      `📦 *Fotos Físicas Listas*\n\n` +
      `¡Tu pedido del evento "${eventName}" está listo para retirar!\n\n` +
      `🏪 Puedes pasar a recogerlo en nuestro local.\n` +
      `📞 Cualquier consulta, no dudes en contactarnos.\n\n` +
      `¡Gracias por elegirnos! 📸✨`;

    return this.sendMessage(phoneNumber, message);
  }

  async sendPaymentConfirmation(
    phoneNumber: string,
    eventName: string,
    amount: number,
  ): Promise<boolean> {
    const message =
      `✅ *Pago Confirmado*\n\n` +
      `Evento: ${eventName}\n` +
      `💰 Monto: $${amount}\n\n` +
      `Tu pago ha sido procesado exitosamente.\n` +
      `¡Gracias por confiar en nosotros! 📸✨`;

    return this.sendMessage(phoneNumber, message);
  }
}
