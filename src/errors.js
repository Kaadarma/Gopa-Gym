// Dipakai saat kesalahannya ada di request, misalnya data kurang atau formatnya salah.
// Cukup di-throw dari mana saja, nanti errorHandler yang membalas ke klien.
// Contoh: throw new ClientError('Harga paket harus lebih dari 0')
class ClientError extends Error {
  constructor (message, statusCode = 400) {
    super(message)
    this.statusCode = statusCode
  }
}

// Untuk data yang dicari tapi tidak ada, misalnya paket dengan id yang salah.
class NotFoundError extends ClientError {
  constructor (message) {
    super(message, 404)
  }
}

module.exports = { ClientError, NotFoundError }
