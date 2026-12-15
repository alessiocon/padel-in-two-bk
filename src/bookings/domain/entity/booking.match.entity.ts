export enum MatchPropose { PENDING = "PENDING", ACCEPTED= "ACCEPTED", DECLINED= "DECLINED", REMOVED = "REMOVED"}

export type BookingMatchProps = {
  readonly id:  string;
  readonly proposeByTeamId?: string;           
  readonly status: MatchPropose;
  readonly proposeNumber: number
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

export class BookingMatch {
  private constructor(private readonly props: BookingMatchProps) {}

  public static create(
    input: Omit<BookingMatchProps, 'id' |'updatedAt'>,
    id : string = crypto.randomUUID(),
  ): BookingMatch {

    return new BookingMatch({
      id,
      status: input.status,
      proposeByTeamId: input.proposeByTeamId,
      proposeNumber: input.proposeNumber,
      createdAt: input.createdAt,
      updatedAt: input.createdAt
    });
  }

  public get id(): string { return this.props.id; }
  public get proposeByTeamId(): string | undefined { return this.props.proposeByTeamId; }
  public get proposeNumber(): number { return this.props.proposeNumber; }
  public get status(): MatchPropose { return this.props.status; }
  public get createdAt(): Date { return this.props.createdAt; }
  public get updatedAt(): Date { return this.props.updatedAt; }
  

  public acceptOrDeclienPropose(isAccepted: boolean) : BookingMatch {

    const newMatch = BookingMatch.create({
      ...this.props,
      status: isAccepted ? MatchPropose.ACCEPTED : MatchPropose.DECLINED,
    }, this.props.id)

    return newMatch;
  }

  public remove(): BookingMatch {
    return BookingMatch.reconstitute({ ...this.props, status: MatchPropose.REMOVED });
  }

    public static reconstitute(props: BookingMatchProps): BookingMatch {
      return new BookingMatch(props);
    }


  public toPrimitives() {
    return {
      id:  this.props.id,
      proposeByTeamId: this.props.proposeByTeamId, 
      status: this.props.status,
      proposeNumber: this.props.proposeNumber,
      createdAt: this.props.createdAt,
      updatedAt: this.props.updatedAt,
    };
  }

}
